import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioTrimOptions, AudioTrimResult } from '../../shared/types'
import { audioFileEncodeArgs, formatAudioTs, inferAudioFileFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioTrimOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp3'
  return join(dir, `${name}_trim${ext}`)
}

export async function trimAudio(
  options: AudioTrimOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioTrimResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (!(options.endSec > options.startSec)) {
    throw new Error('结束时间必须大于开始时间')
  }
  if (options.startSec < 0) {
    throw new Error('开始时间不能为负数')
  }

  const info = await probeAudio(options.inputPath)
  if (options.startSec >= info.duration) {
    throw new Error('开始时间超出音频时长')
  }

  const endSec = Math.min(options.endSec, info.duration)
  const clipDuration = endSec - options.startSec
  const start = formatAudioTs(options.startSec)
  const end = formatAudioTs(endSec)
  const fadeIn = Math.max(0, options.fadeInSec ?? 0)
  const fadeOut = Math.max(0, options.fadeOutSec ?? 0)
  const needFade = fadeIn > 0 || fadeOut > 0
  const precise = Boolean(options.precise) || needFade

  const filters: string[] = []
  if (fadeIn > 0) filters.push(`afade=t=in:st=0:d=${fadeIn}`)
  if (fadeOut > 0) {
    const foStart = Math.max(0, clipDuration - fadeOut)
    filters.push(`afade=t=out:st=${foStart}:d=${fadeOut}`)
  }

  let args: string[]
  if (!precise) {
    args = [
      '-y',
      '-ss',
      start,
      '-to',
      end,
      '-i',
      options.inputPath,
      '-vn',
      '-c',
      'copy',
      options.outputPath
    ]
  } else {
    const format = inferAudioFileFormat(options.inputPath) || 'mp3'
    const encode = audioFileEncodeArgs(format, 192)
    args = [
      '-y',
      '-ss',
      start,
      '-to',
      end,
      '-i',
      options.inputPath,
      '-vn',
      ...(filters.length ? ['-af', filters.join(',')] : []),
      ...encode,
      options.outputPath
    ]
  }

  try {
    await runFfmpeg({
      args,
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, clipDuration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  } catch (err) {
    if (signal?.aborted || precise) throw err
    // copy 失败则精确重编码
    const format = inferAudioFileFormat(options.inputPath) || 'mp3'
    await runFfmpeg({
      args: [
        '-y',
        '-ss',
        start,
        '-to',
        end,
        '-i',
        options.inputPath,
        '-vn',
        ...audioFileEncodeArgs(format, 192),
        options.outputPath
      ],
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, clipDuration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  }

  onProgress(100)
  return {
    outputPath: options.outputPath,
    duration: clipDuration,
    sizeAfter: statSync(options.outputPath).size
  }
}
