import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioVolumeOptions, AudioVolumeResult } from '../../shared/types'
import { audioFileEncodeArgs, inferAudioFileFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioVolumeOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp3'
  return join(dir, `${name}_volume${ext}`)
}

export async function adjustAudioVolume(
  options: AudioVolumeOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioVolumeResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)
  const format = inferAudioFileFormat(options.inputPath) || 'mp3'
  let filter: string

  if (options.mode === 'loudnorm') {
    const target = options.targetLufs ?? -16
    filter = `loudnorm=I=${target}:TP=-1.5:LRA=11`
  } else {
    const gain = options.gainDb ?? 0
    filter = `volume=${gain}dB`
  }

  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-vn',
      '-af',
      filter,
      ...audioFileEncodeArgs(format, 192),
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
    sizeAfter: statSync(options.outputPath).size
  }
}
