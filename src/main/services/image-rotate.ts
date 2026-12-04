import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageRotateOptions, ImageRotateResult } from '../../shared/types'

export function defaultImageRotateOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_rotated${ext}`)
}

export async function rotateImage(
  options: ImageRotateOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageRotateResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(10)
  // rotate() 无参：按 EXIF 摆正
  let pipeline = sharp(options.inputPath).rotate()

  if (options.angle !== 0) {
    pipeline = pipeline.rotate(options.angle)
  }
  if (options.flipVertical) {
    pipeline = pipeline.flip()
  }
  if (options.flipHorizontal) {
    pipeline = pipeline.flop()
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
