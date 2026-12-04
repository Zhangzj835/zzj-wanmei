import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageCropOptions, ImageCropRatio, ImageCropResult } from '../../shared/types'

const RATIO_MAP: Record<ImageCropRatio, number> = {
  '1:1': 1,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '3:2': 3 / 2,
  '2:3': 2 / 3
}

export function defaultImageCropOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_cropped${ext}`)
}

function centerCropRect(
  width: number,
  height: number,
  ratio: number
): { left: number; top: number; width: number; height: number } {
  const current = width / height
  if (current > ratio) {
    const w = Math.round(height * ratio)
    return { left: Math.floor((width - w) / 2), top: 0, width: w, height }
  }
  const h = Math.round(width / ratio)
  return { left: 0, top: Math.floor((height - h) / 2), width, height: h }
}

export async function cropImage(
  options: ImageCropOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageCropResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(10)
  const meta = await sharp(options.inputPath).rotate().metadata()
  const iw = meta.width || 0
  const ih = meta.height || 0
  if (!iw || !ih) throw new Error('无法读取图片尺寸')

  let left = 0
  let top = 0
  let width = iw
  let height = ih

  if (options.mode === 'ratio') {
    const ratioKey = options.ratio || '1:1'
    const ratio = RATIO_MAP[ratioKey]
    ;({ left, top, width, height } = centerCropRect(iw, ih, ratio))
  } else {
    left = Math.max(0, Math.round(options.left ?? 0))
    top = Math.max(0, Math.round(options.top ?? 0))
    width = Math.max(1, Math.round(options.width ?? iw))
    height = Math.max(1, Math.round(options.height ?? ih))
    if (left + width > iw) width = iw - left
    if (top + height > ih) height = ih - top
    if (width < 1 || height < 1) throw new Error('裁剪区域无效')
  }

  onProgress(40)
  if (signal?.aborted) throw new Error('任务已取消')

  const info = await sharp(options.inputPath)
    .rotate()
    .extract({ left, top, width, height })
    .toFile(options.outputPath)

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    width: info.width,
    height: info.height
  }
}
