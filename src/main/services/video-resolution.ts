import { basename, dirname, extname, join } from 'path'
import { createHash } from 'crypto'
import { createReadStream, existsSync, unlinkSync, statSync } from 'fs'
import type { ResolutionOptions, ScaleMode } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities } from './gpu'
import { ensureMaxFileSize } from './video-compress'
import { probeVideo } from './video-probe'

export { probeVideo }

function even(n: number): number {
  const v = Math.max(2, Math.round(n))
  return v % 2 === 0 ? v : v + 1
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
): Promise<{
  outputPath: string
  width: number
  height: number
  encoder: string
  sizeAfter: number
  compressedForSize: boolean
}> {
  const info = await probeVideo(options.inputPath)
  const target = computeTargetSize(
    info.width,
    info.height,
    options.width,
    options.height,
    options.scaleMode
  )

  const wantGpu = options.useGpu
  let encoder = ''

  const runEncode = async (useGpu: boolean): Promise<void> => {
    encoder = await encodeOnce(
      options.inputPath,
      options.outputPath,
      target,
      info.duration,
      useGpu,
      (p) => onProgress(Math.min(85, p * 0.85)),
      signal
    )
  }

  try {
    await runEncode(wantGpu)
  } catch (err) {
    if (signal?.aborted) throw err
    if (wantGpu) {
      if (existsSync(options.outputPath)) {
        try {
          unlinkSync(options.outputPath)
        } catch {
          // ignore
        }
      }
      onProgress(0)
      await runEncode(false)
      encoder = `${encoder}（GPU 失败已回退）`
    } else {
      throw err
    }
  }

  let compressedForSize = false
  const maxSizeMB = options.maxSizeMB
  if (maxSizeMB && maxSizeMB > 0) {
    const ensured = await ensureMaxFileSize(
      options.outputPath,
      maxSizeMB,
      info.duration,
      wantGpu,
      (p) => onProgress(Math.min(99, 85 + p * 0.14)),
      signal
    )
    compressedForSize = ensured.compressed
    if (ensured.encoder) {
      encoder = `${encoder} → ${ensured.encoder}`
    }
  }

  onProgress(100)
  return {
    outputPath: options.outputPath,
    ...target,
    encoder,
    sizeAfter: statSync(options.outputPath).size,
    compressedForSize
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
