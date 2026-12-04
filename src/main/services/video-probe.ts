import { extname } from 'path'
import { statSync } from 'fs'
import type { VideoInfo } from '../../shared/types'
import { runFfprobeJson } from './ffmpeg'

export async function probeVideo(inputPath: string): Promise<VideoInfo> {
  const data = await runFfprobeJson(inputPath)
  const streams = (data.streams as Array<Record<string, unknown>>) || []
  const format = (data.format as Record<string, unknown>) || {}
  const video = streams.find((s) => s.codec_type === 'video')
  if (!video) throw new Error('未检测到视频流')

  const width = Number(video.width) || 0
  const height = Number(video.height) || 0
  const duration = Number(format.duration) || Number(video.duration) || 0
  const codec = String(video.codec_name || 'unknown')
  const formatName = String(format.format_name || extname(inputPath).slice(1) || 'unknown')
  const size = Number(format.size) || statSync(inputPath).size

  return {
    path: inputPath,
    width,
    height,
    duration,
    codec,
    format: formatName,
    size
  }
}
