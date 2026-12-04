import { extname } from 'path'
import { statSync } from 'fs'
import type { AudioInfo } from '../../shared/types'
import { runFfprobeJson } from './ffmpeg'

export async function probeAudio(inputPath: string): Promise<AudioInfo> {
  const data = await runFfprobeJson(inputPath)
  const streams = (data.streams as Array<Record<string, unknown>>) || []
  const format = (data.format as Record<string, unknown>) || {}
  const audio = streams.find((s) => s.codec_type === 'audio')
  if (!audio) {
    throw new Error('未检测到音频流')
  }

  const cover = streams.some(
    (s) =>
      s.codec_type === 'video' &&
      (String(s.disposition || '').includes('attached_pic') ||
        Number((s.disposition as Record<string, unknown> | undefined)?.attached_pic) === 1 ||
        String(s.codec_name || '').includes('mjpeg') ||
        String(s.codec_name || '') === 'png')
  )

  // ffprobe disposition is often an object
  const hasCover =
    cover ||
    streams.some((s) => {
      if (s.codec_type !== 'video') return false
      const disp = s.disposition as Record<string, unknown> | undefined
      return Number(disp?.attached_pic) === 1
    })

  const duration = Number(format.duration) || Number(audio.duration) || 0
  const bitrate =
    Number(audio.bit_rate) || Number(format.bit_rate) || 0
  const sampleRate = Number(audio.sample_rate) || 0
  const channels = Number(audio.channels) || 0

  return {
    path: inputPath,
    duration,
    codec: String(audio.codec_name || 'unknown'),
    format: String(format.format_name || extname(inputPath).slice(1) || 'unknown'),
    size: Number(format.size) || statSync(inputPath).size,
    sampleRate,
    channels,
    bitrate,
    hasCover
  }
}
