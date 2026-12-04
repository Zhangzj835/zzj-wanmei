import { basename, dirname, extname, join } from 'path'
import { createHash } from 'crypto'
import { createReadStream, existsSync, unlinkSync, statSync } from 'fs'
import type { ResolutionOptions, ScaleMode, VideoInfo } from '../../shared/types'
import {
  parseFfmpegTimeProgress,
  runFfmpeg,
  runFfprobeJson
} from './ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities } from './gpu'

function even(n: number): number {
  const v = Math.max(2, Math.round(n))
  return v % 2 === 0 ? v : v + 1
}

export async function probeVideo(inputPath: string): Promise<VideoInfo> {
  const data = await runFfprobeJson(inputPath)
  const streams = (data.streams as Array<Record<string, unknown>>) || []
  const format = (data.format as Record<string, unknown>) || {}
  const video = streams.find((s) => s.codec_type === 'video')
  if (!video) throw new Error('未检测到视频流')

  const width = Number(video.width) || 0
  const height = Number(video.height) || 0
  const duration = Number(format.duration) || Number(video.duration) || 0
  const codec = String(video.codec_name || 'unknown')
  const formatName = String(format.format_name || extname(inputPath).slice(1) || 'unknown')
  const size = Number(format.size) || statSync(inputPath).size

  return {
    path: inputPath,
    width,
    height,
    duration,
    codec,
    format: formatName,
    size
  }
}

export function defaultResolutionOutputPath(
  inputPath: string,
  width: number,
  height: number,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_${width}x${height}${ext}`)
}

export function computeTargetSize(
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  scaleMode: ScaleMode
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) {
    return { width: even(width), height: even(height) }
  }

  if (scaleMode === 'fixedWidth') {
    const w = even(width)
    const h = even((w * srcH) / srcW)
    return { width: w, height: h }
  }

  return { width: even(width), height: even(height) }
}

async function encodeOnce(
  inputPath: string,
  outputPath: string,
  target: { width: number; height: number },
  duration: number,
  useGpu: boolean,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<string> {
  const caps = await detectGpuCapabilities()
  const encode = buildVideoEncodeArgs(useGpu && caps.recommendGpu, caps)

  const args = [
    '-y',
    ...encode.preInput,
    '-i',
    inputPath,
    '-vf',
    `scale=${target.width}:${target.height}`,
    ...encode.postInput,
    '-c:a',
    'copy',
    outputPath
  ]

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, duration)
      if (p !== null) onProgress(p)
    }
  })

  return encode.encoderLabel
}

export async function changeResolution(
  options: ResolutionOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ outputPath: string; width: number; height: number; encoder: string }> {
  const info = await probeVideo(options.inputPath)
  const target = computeTargetSize(
    info.width,
    info.height,
    options.width,
    options.height,
    options.scaleMode
  )

  const wantGpu = options.useGpu
  try {
    const encoder = await encodeOnce(
      options.inputPath,
      options.outputPath,
      target,
      info.duration,
      wantGpu,
      onProgress,
      signal
    )
    onProgress(100)
    return { outputPath: options.outputPath, ...target, encoder }
  } catch (err) {
    if (signal?.aborted) throw err
    // GPU 失败时自动回退 CPU
    if (wantGpu) {
      if (existsSync(options.outputPath)) {
        try {
          unlinkSync(options.outputPath)
        } catch {
          // ignore
        }
      }
      onProgress(0)
      const encoder = await encodeOnce(
        options.inputPath,
        options.outputPath,
        target,
        info.duration,
        false,
        onProgress,
        signal
      )
      onProgress(100)
      return { outputPath: options.outputPath, ...target, encoder: `${encoder}（GPU 失败已回退）` }
    }
    throw err
  }
}

export function fileMd5(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('md5')
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}
