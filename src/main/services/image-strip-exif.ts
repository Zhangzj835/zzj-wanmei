import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageStripExifOptions, ImageStripExifResult } from '../../shared/types'

export function defaultImageStripExifOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_noexif${ext}`)
}

export async function stripImageExif(
  options: ImageStripExifOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageStripExifResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  const sizeBefore = statSync(options.inputPath).size
  onProgress(20)

  // rotate() 按 EXIF 摆正；默认写出时不带 withMetadata，即可清除 EXIF/GPS 等
  await sharp(options.inputPath).rotate().toFile(options.outputPath)

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeBefore,
    sizeAfter: statSync(options.outputPath).size
  }
}
