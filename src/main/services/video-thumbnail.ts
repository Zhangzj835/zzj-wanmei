import { existsSync, mkdirSync, readdirSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { ThumbnailOptions, ThumbnailResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultThumbnailOutputPath(
  inputPath: string,
  mode: 'cover' | 'interval',
  imageFormat: 'jpg' | 'png' = 'jpg',
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = imageFormat === 'png' ? '.png' : '.jpg'
  if (mode === 'cover') {
    return join(dir, `${name}_cover${ext}`)
  }
  return join(dir, `${name}_thumbs`)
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

export async function extractThumbnails(
  options: ThumbnailOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ThumbnailResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  const imageFormat = options.imageFormat ?? 'jpg'
  const qArgs = imageFormat === 'png' ? ['-c:v', 'png'] : ['-q:v', '2']

  if (options.mode === 'cover') {
    const timeSec = Math.min(Math.max(options.timeSec ?? 1, 0), Math.max(info.duration - 0.05, 0))
    await runFfmpeg({
      args: [
        '-y',
        '-ss',
        formatTs(timeSec),
        '-i',
        options.inputPath,
        '-frames:v',
        '1',
        ...qArgs,
        options.outputPath
      ],
      signal,
      onStderr: () => {
        onProgress(50)
      }
    })
    onProgress(100)
    return {
      outputPath: options.outputPath,
      files: [options.outputPath],
      count: 1
    }
  }

  const intervalSec = Math.max(options.intervalSec ?? 5, 0.5)
  mkdirSync(options.outputPath, { recursive: true })
  const pattern = join(options.outputPath, `frame_%03d.${imageFormat === 'png' ? 'png' : 'jpg'}`)
  const expected = Math.max(1, Math.floor(info.duration / intervalSec))

  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-vf',
      `fps=1/${intervalSec}`,
      ...qArgs,
      pattern
    ],
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(99, p))
      else if (expected > 0) onProgress(Math.min(90, (1 / expected) * 100))
    }
  })

  const files = readdirSync(options.outputPath)
    .filter((f) => f.startsWith('frame_'))
    .sort()
    .map((f) => join(options.outputPath, f))

  onProgress(100)
  return {
    outputPath: options.outputPath,
    files,
    count: files.length
  }
}

export function thumbnailOutputExists(path: string): boolean {
  return existsSync(path) && (statSync(path).isFile() || statSync(path).isDirectory())
}
