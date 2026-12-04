import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageResizeOptions, ImageResizeResult } from '../../shared/types'

export function defaultImageResizeOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_resized${ext}`)
}

export async function resizeImage(
  options: ImageResizeOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageResizeResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  const width = Math.max(1, Math.round(options.width))
  const height = options.height ? Math.max(1, Math.round(options.height)) : undefined

  onProgress(10)
  let pipeline = sharp(options.inputPath).rotate()

  if (options.scaleMode === 'maxEdge') {
    pipeline = pipeline.resize({
      width,
      height: width,
      fit: 'inside',
      withoutEnlargement: true
    })
  } else if (options.scaleMode === 'fixedWidth') {
    pipeline = pipeline.resize({ width, withoutEnlargement: false })
  } else {
    if (!height) throw new Error('exact 模式需要指定高度')
    pipeline = pipeline.resize({ width, height, fit: 'fill' })
  }

  onProgress(50)
  if (signal?.aborted) throw new Error('任务已取消')

  const info = await pipeline.toFile(options.outputPath)
  onProgress(100)

  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    width: info.width,
    height: info.height
  }
}
