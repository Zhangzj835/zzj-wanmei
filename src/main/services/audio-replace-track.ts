import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioReplaceTrackOptions, AudioReplaceTrackResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'
import { probeVideo } from './video-probe'

export function defaultAudioReplaceTrackOutputPath(
  videoPath: string,
  outputDir?: string
): string {
  const dir = outputDir || dirname(videoPath)
  const name = basename(videoPath, extname(videoPath))
  const ext = extname(videoPath) || '.mp4'
  return join(dir, `${name}_replaced${ext}`)
}

export async function replaceVideoAudioTrack(
  options: AudioReplaceTrackOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioReplaceTrackResult> {
  if (!existsSync(options.videoPath)) {
    throw new Error('视频文件不存在')
  }
  if (!existsSync(options.audioPath)) {
    throw new Error('音频文件不存在')
  }

  const video = await probeVideo(options.videoPath)
  const audio = await probeAudio(options.audioPath)
  const progressDur =
    options.align === 'shortest'
      ? Math.min(video.duration, audio.duration)
      : video.duration

  const args: string[] = ['-y', '-i', options.videoPath]

  if (options.align === 'loop') {
    args.push('-stream_loop', '-1', '-i', options.audioPath)
  } else {
    args.push('-i', options.audioPath)
  }

  args.push('-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k')

  if (options.align === 'shortest' || options.align === 'loop') {
    args.push('-shortest')
  } else if (options.align === 'pad') {
    // 音频短于视频时用 apad 补静音，长于视频时截断
    args.push('-af', 'apad', '-shortest')
  }

  args.push(options.outputPath)

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, progressDur || video.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
