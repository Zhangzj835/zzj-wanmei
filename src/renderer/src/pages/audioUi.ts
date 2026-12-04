import type { AudioInfo } from '../../../shared/types'

export interface AudioFileEntry {
  path: string
  info: AudioInfo | null
  error?: string
}

export function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

export function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function audioMeta(info: AudioInfo): string {
  const br = info.bitrate > 0 ? `${Math.round(info.bitrate / 1000)} kbps · ` : ''
  return `${info.codec} · ${formatDuration(info.duration)} · ${br}${formatMB(info.size)}`
}

export async function loadAudioEntries(paths: string[]): Promise<AudioFileEntry[]> {
  const entries: AudioFileEntry[] = []
  for (const path of paths) {
    try {
      entries.push({ path, info: await window.wanmeiAPI.probeAudio(path) })
    } catch (err) {
      entries.push({
        path,
        info: null,
        error: err instanceof Error ? err.message : String(err)
      })
    }
  }
  return entries
}
