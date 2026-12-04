import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioCompressOptions, AudioCompressResult } from '../../shared/types'
import { AUDIO_FILE_EXT, audioFileEncodeArgs, compressTargetFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioCompressOutputPath(
  inputPath: string,
  formatExt: string,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = formatExt.startsWith('.') ? formatExt : `.${formatExt}`
  return join(dir, `${name}_compressed${ext}`)
}

export async function compressAudio(
  options: AudioCompressOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioCompressResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)
  const bitrate = options.bitrateKbps ?? 128
  const format = compressTargetFormat(options.inputPath, options.format)
  const sizeBefore = info.size

  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-vn',
      ...audioFileEncodeArgs(format, bitrate),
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
    sizeBefore,
    sizeAfter: statSync(options.outputPath).size,
    bitrateKbps: bitrate
  }
}

export function audioCompressExtForInput(inputPath: string, format?: AudioCompressOptions['format']): string {
  return AUDIO_FILE_EXT[compressTargetFormat(inputPath, format)]
}
