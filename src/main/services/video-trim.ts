import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { TrimOptions, TrimResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultTrimOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_trim${ext}`)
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

export async function trimVideo(
  options: TrimOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<TrimResult> {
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
  const start = formatTs(options.startSec)
  const end = formatTs(endSec)
  const precise = Boolean(options.precise)

  const args = precise
    ? [
        '-y',
        '-ss',
        start,
        '-to',
        end,
        '-i',
        options.inputPath,
        '-c:v',
        'libx264',
        '-crf',
        '18',
        '-preset',
        'fast',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        options.outputPath
      ]
    : [
        '-y',
        '-ss',
        start,
        '-to',
        end,
        '-i',
        options.inputPath,
        '-c',
        'copy',
        '-avoid_negative_ts',
        'make_zero',
        options.outputPath
      ]

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, clipDuration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    duration: clipDuration,
    sizeAfter: statSync(options.outputPath).size
  }
}
