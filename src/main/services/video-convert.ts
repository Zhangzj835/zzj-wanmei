import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { ConvertFormat, ConvertOptions, ConvertResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

const EXT: Record<ConvertFormat, string> = {
  mp4: '.mp4',
  mov: '.mov',
  mkv: '.mkv',
  webm: '.webm',
  avi: '.avi'
}

export function defaultConvertOutputPath(
  inputPath: string,
  format: ConvertFormat,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_converted${EXT[format]}`)
}

function reencodeArgs(format: ConvertFormat, audioOnly: boolean): string[] {
  if (audioOnly) {
    if (format === 'webm') {
      return ['-vn', '-c:a', 'libopus', '-b:a', '128k']
    }
    if (format === 'avi') {
      return ['-vn', '-c:a', 'mp3', '-b:a', '192k']
    }
    // mp4 / mov / mkv：纯音频封装（如 M4A → MP4）
    return ['-vn', '-c:a', 'aac', '-b:a', '192k']
  }

  if (format === 'webm') {
    return ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k']
  }
  if (format === 'avi') {
    return ['-c:v', 'libx264', '-crf', '20', '-preset', 'fast', '-c:a', 'mp3', '-b:a', '192k']
  }
  return ['-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-c:a', 'aac', '-b:a', '192k']
}

export async function convertVideo(
  options: ConvertOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ConvertResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath, { allowAudioOnly: true })
  const audioOnly = !info.hasVideo
  if (audioOnly && !info.hasAudio) {
    throw new Error('未检测到可转换的音视频流')
  }

  const preferCopy = options.preferCopy !== false
  const srcExt = extname(options.inputPath).toLowerCase()
  const sameContainer = srcExt === EXT[options.format]
  // webm 通常无法从任意源直接 copy；纯音频 webm 也走重编码更稳妥
  const canTryCopy =
    preferCopy && options.format !== 'webm' && !sameContainer

  if (canTryCopy) {
    try {
      await runFfmpeg({
        args: [
          '-y',
          '-i',
          options.inputPath,
          '-c',
          'copy',
          '-map',
          '0',
          options.outputPath
        ],
        signal,
        onStderr: (chunk) => {
          const p = parseFfmpegTimeProgress(chunk, info.duration)
          if (p !== null) onProgress(Math.min(99, p))
        }
      })
      onProgress(100)
      return {
        outputPath: options.outputPath,
        copied: true,
        sizeAfter: statSync(options.outputPath).size
      }
    } catch (err) {
      if (signal?.aborted) throw err
      // fall through to re-encode
    }
  }

  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      ...reencodeArgs(options.format, audioOnly),
      options.outputPath
    ],
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    copied: false,
    sizeAfter: statSync(options.outputPath).size
  }
}
