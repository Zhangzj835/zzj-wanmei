import { basename, dirname, extname, join } from 'path'
import { copyFileSync, existsSync, renameSync, statSync, unlinkSync } from 'fs'
import type { CompressOptions, CompressResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities } from './gpu'
import { probeVideo } from './video-probe'

const AUDIO_BITRATE = 128_000

export function defaultCompressOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_compressed${ext}`)
}

/** 根据目标体积与时长估算视频码率（kbps） */
export function estimateVideoBitrateKbps(maxSizeMB: number, durationSec: number, factor = 0.9): number {
  const duration = Math.max(durationSec, 0.5)
  const maxBits = maxSizeMB * 1024 * 1024 * 8 * factor
  const videoBits = Math.max(maxBits - AUDIO_BITRATE * duration, 80_000 * duration)
  return Math.max(80, Math.floor(videoBits / duration / 1000))
}

async function encodeToFile(
  inputPath: string,
  outputPath: string,
  duration: number,
  useGpu: boolean,
  encodeOpts: { videoBitrateKbps?: number; quality?: number },
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
  scale?: { width: number; height: number }
): Promise<string> {
  const caps = await detectGpuCapabilities()
  const encode = buildVideoEncodeArgs(useGpu && caps.recommendGpu, caps, encodeOpts)
  const args = [
    '-y',
    ...encode.preInput,
    '-i',
    inputPath,
    ...(scale ? ['-vf', `scale=${scale.width}:${scale.height}`] : []),
    ...encode.postInput,
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputPath
  ]

  try {
    await runFfmpeg({
      args,
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, duration)
        if (p !== null) onProgress(p)
      }
    })
    return encode.encoderLabel
  } catch (err) {
    if (signal?.aborted) throw err
    if (useGpu && caps.recommendGpu) {
      if (existsSync(outputPath)) {
        try {
          unlinkSync(outputPath)
        } catch {
          // ignore
        }
      }
      const cpuEncode = buildVideoEncodeArgs(false, caps, encodeOpts)
      const cpuArgs = [
        '-y',
        '-i',
        inputPath,
        ...(scale ? ['-vf', `scale=${scale.width}:${scale.height}`] : []),
        ...cpuEncode.postInput,
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        outputPath
      ]
      await runFfmpeg({
        args: cpuArgs,
        signal,
        onStderr: (chunk) => {
          const p = parseFfmpegTimeProgress(chunk, duration)
          if (p !== null) onProgress(p)
        }
      })
      return `${cpuEncode.encoderLabel}（GPU 失败已回退）`
    }
    throw err
  }
}

/**
 * 若文件超过 maxSizeMB，按目标码率重压到临时文件再替换。
 * 最多尝试 3 次（逐步降低码率）。
 */
export async function ensureMaxFileSize(
  filePath: string,
  maxSizeMB: number,
  durationSec: number,
  useGpu: boolean,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ compressed: boolean; finalSize: number; encoder?: string }> {
  const maxBytes = maxSizeMB * 1024 * 1024
  let currentSize = statSync(filePath).size
  if (currentSize <= maxBytes) {
    return { compressed: false, finalSize: currentSize }
  }

  let bitrate = estimateVideoBitrateKbps(maxSizeMB, durationSec, 0.88)
  let encoder = ''
  const tmpPath = join(dirname(filePath), `.wanmei_tmp_${basename(filePath)}`)

  for (let attempt = 1; attempt <= 3; attempt++) {
    if (signal?.aborted) throw new Error('任务已取消')
    onProgress(Math.min(95, 40 + attempt * 15))

    if (existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath)
      } catch {
        // ignore
      }
    }

    encoder = await encodeToFile(
      filePath,
      tmpPath,
      durationSec,
      useGpu,
      { videoBitrateKbps: bitrate },
      (p) => onProgress(Math.min(99, 50 + p * 0.45)),
      signal
    )

    const newSize = statSync(tmpPath).size
    // 用压缩结果替换原输出
    try {
      unlinkSync(filePath)
    } catch {
      // ignore
    }
    renameSync(tmpPath, filePath)
    currentSize = newSize

    if (currentSize <= maxBytes) {
      return { compressed: true, finalSize: currentSize, encoder }
    }
    bitrate = Math.max(80, Math.floor(bitrate * 0.75))
  }

  return { compressed: true, finalSize: currentSize, encoder }
}

export async function compressVideo(
  options: CompressOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<CompressResult> {
  const info = await probeVideo(options.inputPath)
  const sizeBefore = info.size
  const useGpu = options.useGpu

  if (options.maxSizeMB && options.maxSizeMB > 0) {
    // 已小于目标体积：直接复制
    if (sizeBefore <= options.maxSizeMB * 1024 * 1024) {
      if (options.inputPath !== options.outputPath) {
        copyFileSync(options.inputPath, options.outputPath)
      }
      onProgress(100)
      return {
        outputPath: options.outputPath,
        sizeBefore,
        sizeAfter: sizeBefore,
        compressed: false,
        encoder: 'copy（已小于目标体积）'
      }
    }

    const bitrate = estimateVideoBitrateKbps(options.maxSizeMB, info.duration, 0.9)
    let encoder = await encodeToFile(
      options.inputPath,
      options.outputPath,
      info.duration,
      useGpu,
      { videoBitrateKbps: bitrate },
      (p) => onProgress(Math.min(80, p * 0.8)),
      signal
    )

    const ensured = await ensureMaxFileSize(
      options.outputPath,
      options.maxSizeMB,
      info.duration,
      useGpu,
      (p) => onProgress(Math.min(99, 80 + p * 0.2)),
      signal
    )
    if (ensured.encoder) encoder = ensured.encoder

    onProgress(100)
    return {
      outputPath: options.outputPath,
      sizeBefore,
      sizeAfter: ensured.finalSize,
      compressed: true,
      encoder
    }
  }

  // 质量模式 CRF
  const quality = options.crf ?? 28
  const encoder = await encodeToFile(
    options.inputPath,
    options.outputPath,
    info.duration,
    useGpu,
    { quality },
    onProgress,
    signal
  )
  const sizeAfter = statSync(options.outputPath).size
  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeBefore,
    sizeAfter,
    compressed: sizeAfter < sizeBefore,
    encoder
  }
}
