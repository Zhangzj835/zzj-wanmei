import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { VideoGifOptions, VideoGifResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultVideoGifOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_preview.gif`)
}

function formatTs(sec: number): string {
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = s % 60
  const whole = Math.floor(rest)
  const ms = Math.round((rest - whole) * 1000)
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${pad(h)}:${pad(m)}:${pad(whole)}.${pad(ms, 3)}`
}

export async function exportVideoGif(
  options: VideoGifOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoGifResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (!(options.endSec > options.startSec)) {
    throw new Error('结束时间必须大于开始时间')
  }
  if (options.startSec < 0) {
    throw new Error('开始时间不能为负数')
  }

  const info = await probeVideo(options.inputPath)
  if (options.startSec >= info.duration) {
    throw new Error('开始时间超出视频时长')
  }

  const endSec = Math.min(options.endSec, info.duration)
  const clipDuration = endSec - options.startSec
  const fps = Math.max(1, Math.min(30, options.fps ?? 10))
  const maxEdge = options.maxEdge ?? 480
  const scale =
    maxEdge > 0
      ? `scale='min(${maxEdge},iw)':-1:flags=lanczos`
      : 'scale=iw:-1:flags=lanczos'

  const vf = `fps=${fps},${scale},split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`

  await runFfmpeg({
    args: [
      '-y',
      '-ss',
      formatTs(options.startSec),
      '-to',
      formatTs(endSec),
      '-i',
      options.inputPath,
      '-an',
      '-vf',
      vf,
      '-loop',
      '0',
      options.outputPath
    ],
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, clipDuration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    duration: clipDuration
  }
}
