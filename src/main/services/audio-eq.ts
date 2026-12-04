import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioEqOptions, AudioEqPreset, AudioEqResult } from '../../shared/types'
import { audioFileEncodeArgs, inferAudioFileFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioEqOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp3'
  return join(dir, `${name}_eq${ext}`)
}

function presetFilters(preset: AudioEqPreset, options: AudioEqOptions): string {
  if (preset === 'voice') {
    return 'equalizer=f=300:t=q:w=1:g=-2,equalizer=f=2500:t=q:w=1:g=3,treble=g=2'
  }
  if (preset === 'bass') {
    return 'bass=g=6:f=100,treble=g=-1'
  }
  if (preset === 'podcast') {
    return 'highpass=f=80,equalizer=f=2000:t=q:w=1:g=3,equalizer=f=5000:t=q:w=1:g=2,treble=g=1'
  }
  if (preset === 'custom') {
    const bass = options.bassDb ?? 0
    const mid = options.midDb ?? 0
    const treble = options.trebleDb ?? 0
    return [
      `bass=g=${bass}`,
      `equalizer=f=1000:t=q:w=1:g=${mid}`,
      `treble=g=${treble}`
    ].join(',')
  }
  return 'anull'
}

export async function equalizeAudio(
  options: AudioEqOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioEqResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)
  const format = inferAudioFileFormat(options.inputPath) || 'mp3'
  const filter = presetFilters(options.preset, options)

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
