import { appendFileSync, existsSync, unlinkSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { randomUUID } from 'crypto'
import type { CloneMode, CloneOptions, CloneResult } from '../../shared/types'
import { recommendDropFrameCount } from '../../shared/types'
import { fileMd5 } from './video-resolution'
import { probeVideo } from './video-probe'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities } from './gpu'

export function defaultCloneOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_clone${ext}`)
}

function applyPaddingFallback(outputPath: string): void {
  const tag = `\nwanmei-clone-pad:${randomUUID()}\n`
  appendFileSync(outputPath, tag)
}

/** 均匀选取要丢弃的帧下标（0-based） */
export function pickDropFrameIndices(totalFrames: number, dropCount: number): number[] {
  const maxDrop = Math.max(0, totalFrames - 1)
  const n = Math.min(Math.max(0, Math.floor(dropCount)), maxDrop)
  if (n === 0 || totalFrames <= 1) return []

  const indices: number[] = []
  for (let i = 1; i <= n; i++) {
    indices.push(Math.min(totalFrames - 1, Math.round((i * totalFrames) / (n + 1))))
  }
  return Array.from(new Set(indices)).sort((a, b) => a - b)
}

function buildDropSelectFilter(indices: number[]): string {
  if (indices.length === 0) {
    return 'null'
  }
  const cond = indices.map((i) => `eq(n\\,${i})`).join('+')
  return `select='not(${cond})',setpts=N/FRAME_RATE/TB`
}

async function cloneByMetadata(
  inputPath: string,
  outputPath: string,
  duration: number,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const stamp = new Date().toISOString()
  const uuid = randomUUID()

  const args = [
    '-y',
    '-i',
    inputPath,
    '-map_metadata',
    '-1',
    '-metadata',
    `title=Wanmei Clone ${uuid.slice(0, 8)}`,
    '-metadata',
    `comment=wanmei-clone-${uuid}`,
    '-metadata',
    `creation_time=${stamp}`,
    '-c',
    'copy',
    outputPath
  ]

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, duration)
      if (p !== null) onProgress(Math.min(95, p))
    }
  })
}

async function cloneByDropFrames(
  inputPath: string,
  outputPath: string,
  duration: number,
  hasAudio: boolean,
  dropIndices: number[],
  useGpu: boolean,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const caps = await detectGpuCapabilities()
  const wantGpu = useGpu && caps.recommendGpu
  const encode = buildVideoEncodeArgs(wantGpu, caps, { quality: 23 })
  const vf = buildDropSelectFilter(dropIndices)
  const stamp = new Date().toISOString()
  const uuid = randomUUID()

  const buildArgs = (
    preInput: string[],
    postInput: string[]
  ): string[] => [
    '-y',
    ...preInput,
    '-i',
    inputPath,
    '-vf',
    vf,
    ...postInput,
    ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k', '-shortest'] : ['-an']),
    '-map_metadata',
    '-1',
    '-metadata',
    `title=Wanmei Clone ${uuid.slice(0, 8)}`,
    '-metadata',
    `comment=wanmei-clone-frames-${uuid}`,
    '-metadata',
    `creation_time=${stamp}`,
    '-movflags',
    '+faststart',
    outputPath
  ]

  try {
    await runFfmpeg({
      args: buildArgs(encode.preInput, encode.postInput),
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, duration)
        if (p !== null) onProgress(Math.min(95, p))
      }
    })
  } catch (err) {
    if (signal?.aborted) throw err
    if (!wantGpu) throw err
    if (existsSync(outputPath)) {
      try {
        unlinkSync(outputPath)
      } catch {
        // ignore
      }
    }
    const cpuEncode = buildVideoEncodeArgs(false, caps, { quality: 23 })
    await runFfmpeg({
      args: buildArgs(cpuEncode.preInput, cpuEncode.postInput),
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, duration)
        if (p !== null) onProgress(Math.min(95, p))
      }
    })
  }
}

export async function cloneVideo(
  options: CloneOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<CloneResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const mode: CloneMode = options.mode === 'dropFrames' ? 'dropFrames' : 'metadata'
  const info = await probeVideo(options.inputPath)
  const md5Before = await fileMd5(options.inputPath)

  let droppedFrames: number | undefined

  if (mode === 'dropFrames') {
    const requested =
      options.dropFrameCount ?? recommendDropFrameCount(info.frameCount)
    if (!Number.isFinite(requested) || requested < 1) {
      throw new Error('抽帧数量至少为 1')
    }
    if (info.frameCount < 2) {
      throw new Error('视频帧数过少，无法抽帧克隆')
    }
    const indices = pickDropFrameIndices(info.frameCount, requested)
    if (indices.length === 0) {
      throw new Error('有效抽帧数量为 0，请增大抽帧数量或检查视频')
    }
    droppedFrames = indices.length
    await cloneByDropFrames(
      options.inputPath,
      options.outputPath,
      info.duration,
      info.hasAudio,
      indices,
      options.useGpu !== false,
      onProgress,
      signal
    )
  } else {
    await cloneByMetadata(
      options.inputPath,
      options.outputPath,
      info.duration,
      onProgress,
      signal
    )
  }

  let md5After = await fileMd5(options.outputPath)
  if (md5After === md5Before) {
    applyPaddingFallback(options.outputPath)
    md5After = await fileMd5(options.outputPath)
  }

  onProgress(100)

  return {
    outputPath: options.outputPath,
    md5Before,
    md5After,
    mode,
    droppedFrames
  }
}
