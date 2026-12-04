import { extname } from 'path'
import { statSync } from 'fs'
import type { VideoInfo } from '../../shared/types'
import { runFfprobeJson } from './ffmpeg'

/** 解析 ffprobe 的 r_frame_rate / avg_frame_rate（如 "30000/1001"） */
export function parseFrameRate(rate: unknown): number {
  if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) return rate
  if (typeof rate !== 'string' || !rate) return 0
  const parts = rate.split('/')
  if (parts.length === 2) {
    const num = Number(parts[0])
    const den = Number(parts[1])
    if (num > 0 && den > 0) return num / den
  }
  const n = Number(rate)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export async function probeVideo(inputPath: string): Promise<VideoInfo> {
  const data = await runFfprobeJson(inputPath)
  const streams = (data.streams as Array<Record<string, unknown>>) || []
  const format = (data.format as Record<string, unknown>) || {}
  const video = streams.find((s) => s.codec_type === 'video')
  if (!video) throw new Error('未检测到视频流')
  const audio = streams.find((s) => s.codec_type === 'audio')

  const width = Number(video.width) || 0
  const height = Number(video.height) || 0
  const duration = Number(format.duration) || Number(video.duration) || 0
  const codec = String(video.codec_name || 'unknown')
  const formatName = String(format.format_name || extname(inputPath).slice(1) || 'unknown')
  const size = Number(format.size) || statSync(inputPath).size
  const fps =
    parseFrameRate(video.avg_frame_rate) || parseFrameRate(video.r_frame_rate) || 0
  const nbFrames = Number(video.nb_frames)
  const frameCount =
    Number.isFinite(nbFrames) && nbFrames > 0
      ? Math.round(nbFrames)
      : fps > 0 && duration > 0
        ? Math.max(1, Math.round(duration * fps))
        : 0

  return {
    path: inputPath,
    width,
    height,
    duration,
    codec,
    format: formatName,
    size,
    hasAudio: Boolean(audio),
    audioCodec: audio ? String(audio.codec_name || 'unknown') : undefined,
    fps: Math.round(fps * 1000) / 1000,
    frameCount
  }
}
