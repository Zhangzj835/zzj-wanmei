import type { AudioInfo, ImageInfo, VideoInfo } from '../../../shared/types'

export interface MediaFileEntry<T> {
  path: string
  info: T | null
  error?: string
}

export async function loadVideoEntries(paths: string[]): Promise<MediaFileEntry<VideoInfo>[]> {
  const entries: MediaFileEntry<VideoInfo>[] = []
  for (const path of paths) {
    try {
      entries.push({ path, info: await window.wanmeiAPI.probeVideo(path) })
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

export async function loadImageEntries(paths: string[]): Promise<MediaFileEntry<ImageInfo>[]> {
  const entries: MediaFileEntry<ImageInfo>[] = []
  for (const path of paths) {
    try {
      entries.push({ path, info: await window.wanmeiAPI.probeImage(path) })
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

export async function loadAudioEntries(paths: string[]): Promise<MediaFileEntry<AudioInfo>[]> {
  const entries: MediaFileEntry<AudioInfo>[] = []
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
