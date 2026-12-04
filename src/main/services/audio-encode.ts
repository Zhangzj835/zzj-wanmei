import type { AudioFileFormat } from '../../shared/types'

export const AUDIO_FILE_EXT: Record<AudioFileFormat, string> = {
  mp3: '.mp3',
  m4a: '.m4a',
  wav: '.wav',
  flac: '.flac',
  ogg: '.ogg'
}

export function audioFileEncodeArgs(format: AudioFileFormat, bitrateKbps: number): string[] {
  const br = Math.max(32, Math.min(320, Math.round(bitrateKbps)))
  if (format === 'mp3') {
    return ['-c:a', 'libmp3lame', '-b:a', `${br}k`]
  }
  if (format === 'm4a') {
    return ['-c:a', 'aac', '-b:a', `${br}k`]
  }
  if (format === 'ogg') {
    return ['-c:a', 'libvorbis', '-b:a', `${br}k`]
  }
  if (format === 'flac') {
    return ['-c:a', 'flac']
  }
  return ['-c:a', 'pcm_s16le']
}

export function inferAudioFileFormat(inputPath: string): AudioFileFormat | null {
  const lower = inputPath.toLowerCase()
  if (lower.endsWith('.mp3')) return 'mp3'
  if (lower.endsWith('.m4a') || lower.endsWith('.aac') || lower.endsWith('.mp4')) return 'm4a'
  if (lower.endsWith('.wav')) return 'wav'
  if (lower.endsWith('.flac')) return 'flac'
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'ogg'
  return null
}

/** 压缩时：无损默认转 mp3，有损保持同类 */
export function compressTargetFormat(inputPath: string, forced?: AudioFileFormat): AudioFileFormat {
  if (forced) return forced
  const inferred = inferAudioFileFormat(inputPath)
  if (!inferred || inferred === 'wav' || inferred === 'flac') return 'mp3'
  return inferred
}

export function formatAudioTs(sec: number): string {
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = s % 60
  const whole = Math.floor(rest)
  const ms = Math.round((rest - whole) * 1000)
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${pad(h)}:${pad(m)}:${pad(whole)}.${pad(ms, 3)}`
}

/** atempo 单段仅支持 0.5–2.0，串联扩展到约 0.25–4 */
export function buildAtempoChain(speed: number): string {
  let remaining = speed
  const parts: string[] = []
  while (remaining > 2.0001) {
    parts.push('atempo=2.0')
    remaining /= 2
  }
  while (remaining < 0.5 - 1e-6) {
    parts.push('atempo=0.5')
    remaining /= 0.5
  }
  parts.push(`atempo=${remaining.toFixed(4)}`)
  return parts.join(',')
}
