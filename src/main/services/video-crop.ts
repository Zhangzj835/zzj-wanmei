import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { VideoCropOptions, VideoCropRatio, VideoCropResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

const RATIO_MAP: Record<VideoCropRatio, number> = {
  '1:1': 1,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '3:2': 3 / 2,
  '2:3': 2 / 3
}

export function defaultVideoCropOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_cropped${ext}`)
}

function centerCropRect(
  width: number,
  height: number,
  ratio: number
): { left: number; top: number; width: number; height: number } {
  const current = width / height
  if (current > ratio) {
    const w = Math.floor(height * ratio / 2) * 2
    return { left: Math.floor((width - w) / 4) * 2, top: 0, width: Math.max(2, w), height }
  }
  const h = Math.floor(width / ratio / 2) * 2
  return { left: 0, top: Math.floor((height - h) / 4) * 2, width, height: Math.max(2, h) }
}

function even(n: number): number {
  const v = Math.max(2, Math.floor(n))
  return v % 2 === 0 ? v : v - 1
}

export async function cropVideo(
  options: VideoCropOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoCropResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  const iw = info.width
  const ih = info.height
  if (!iw || !ih) throw new Error('无法读取视频尺寸')

  let left = 0
  let top = 0
  let width = iw
  let height = ih

  if (options.mode === 'ratio') {
    const ratioKey = options.ratio || '1:1'
    ;({ left, top, width, height } = centerCropRect(iw, ih, RATIO_MAP[ratioKey]))
  } else {
    left = Math.max(0, Math.round(options.left ?? 0))
    top = Math.max(0, Math.round(options.top ?? 0))
    width = Math.max(2, Math.round(options.width ?? iw))
    height = Math.max(2, Math.round(options.height ?? ih))
    if (left + width > iw) width = iw - left
    if (top + height > ih) height = ih - top
    if (width < 2 || height < 2) throw new Error('裁剪区域无效')
  }

  width = even(width)
  height = even(height)
  left = Math.min(left, iw - width)
  top = Math.min(top, ih - height)
  left = Math.max(0, even(left) === left ? left : left - 1)
  top = Math.max(0, even(top) === top ? top : top - 1)

  const crop = `crop=${width}:${height}:${left}:${top}`
  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-vf',
      crop,
      '-c:v',
      'libx264',
      '-crf',
      '18',
      '-preset',
      'fast',
      '-c:a',
      'copy',
      options.outputPath
    ],
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    width,
    height
  }
}
