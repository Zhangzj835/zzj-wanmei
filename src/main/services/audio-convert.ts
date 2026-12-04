import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioConvertOptions, AudioConvertResult, AudioFileFormat } from '../../shared/types'
import { AUDIO_FILE_EXT, audioFileEncodeArgs } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioConvertOutputPath(
  inputPath: string,
  format: AudioFileFormat,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_converted${AUDIO_FILE_EXT[format]}`)
}

export async function convertAudio(
  options: AudioConvertOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioConvertResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)
  const bitrate = options.bitrateKbps ?? 192
  const args = [
    '-y',
    '-i',
    options.inputPath,
    '-vn',
    ...audioFileEncodeArgs(options.format, bitrate),
    options.outputPath
  ]

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
