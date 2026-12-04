import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioCoverOptions, AudioCoverResult } from '../../shared/types'
import { audioFileEncodeArgs, inferAudioFileFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioCoverOutputPath(
  inputPath: string,
  mode: AudioCoverOptions['mode'],
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  if (mode === 'export') {
    return join(dir, `${name}_cover.jpg`)
  }
  const ext = extname(inputPath) || '.mp3'
  const suffix = mode === 'clear' ? '_nocover' : '_cover'
  return join(dir, `${name}${suffix}${ext}`)
}

export async function processAudioCover(
  options: AudioCoverOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioCoverResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)

  if (options.mode === 'export') {
    if (!info.hasCover) {
      throw new Error('该文件没有专辑封面')
    }
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-an',
        '-c:v',
        'mjpeg',
        '-frames:v',
        '1',
        options.outputPath
      ],
      signal,
      onStderr: () => {
        onProgress(50)
      }
    })
    onProgress(100)
    return {
      outputPath: options.outputPath,
      sizeAfter: statSync(options.outputPath).size
    }
  }

  if (options.mode === 'clear') {
    const format = inferAudioFileFormat(options.inputPath) || 'mp3'
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-map',
        '0:a:0',
        ...audioFileEncodeArgs(format, Math.max(128, Math.round(info.bitrate / 1000) || 192)),
        '-map_metadata',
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
      sizeAfter: statSync(options.outputPath).size
    }
  }

  // embed
  if (!options.coverImagePath || !existsSync(options.coverImagePath)) {
    throw new Error('请选择封面图片')
  }

  const format = inferAudioFileFormat(options.inputPath) || 'mp3'
  // 多数容器：音频 + 附加图片流
  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-i',
      options.coverImagePath,
      '-map',
      '0:a:0',
      '-map',
      '1:0',
      ...audioFileEncodeArgs(format, 192),
      '-c:v',
      'mjpeg',
      '-disposition:v:0',
      'attached_pic',
      '-map_metadata',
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
    sizeAfter: statSync(options.outputPath).size
  }
}
