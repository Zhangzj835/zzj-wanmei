import { existsSync, statSync } from 'fs'
import { dirname, join } from 'path'
import type { AudioFileFormat, AudioMixOptions, AudioMixResult } from '../../shared/types'
import { AUDIO_FILE_EXT, audioFileEncodeArgs } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioMixOutputPath(
  inputPaths: string[],
  format: AudioFileFormat = 'mp3',
  outputDir?: string
): string {
  const first = inputPaths[0]
  if (!first) throw new Error('至少需要一个音轨')
  const dir = outputDir || dirname(first)
  return join(dir, `mixed_audio${AUDIO_FILE_EXT[format]}`)
}

export async function mixAudio(
  options: AudioMixOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioMixResult> {
  if (options.tracks.length < 2) {
    throw new Error('混音至少需要 2 个音轨')
  }
  for (const t of options.tracks) {
    if (!existsSync(t.path)) throw new Error(`文件不存在：${t.path}`)
  }

  const format = options.format || 'mp3'
  const bitrate = options.bitrateKbps ?? 192

  let maxDur = 0
  for (const t of options.tracks) {
    const info = await probeAudio(t.path)
    const delay = t.delaySec ?? 0
    maxDur = Math.max(maxDur, info.duration + delay)
  }

  const args: string[] = ['-y']
  for (const t of options.tracks) {
    args.push('-i', t.path)
  }

  const parts: string[] = []
  const labels: string[] = []
  options.tracks.forEach((t, i) => {
    const vol = t.volume ?? 1
    const delayMs = Math.max(0, Math.round((t.delaySec ?? 0) * 1000))
    const chain: string[] = []
    if (delayMs > 0) chain.push(`adelay=${delayMs}|${delayMs}`)
    chain.push(`volume=${vol}`)
    const label = `a${i}`
    parts.push(`[${i}:a]${chain.join(',')}[${label}]`)
    labels.push(`[${label}]`)
  })
  parts.push(
    `${labels.join('')}amix=inputs=${options.tracks.length}:duration=longest:normalize=0[aout]`
  )

  args.push(
    '-filter_complex',
    parts.join(';'),
    '-map',
    '[aout]',
    ...audioFileEncodeArgs(format, bitrate),
    options.outputPath
  )

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, maxDur)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
