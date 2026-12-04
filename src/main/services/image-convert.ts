import { existsSync, writeFileSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageConvertOptions, ImageConvertResult, ImageFormat } from '../../shared/types'
import { encodeBmp24 } from './image-bmp'

const EXT: Record<ImageFormat, string> = {
  jpg: '.jpg',
  png: '.png',
  webp: '.webp',
  bmp: '.bmp',
  ico: '.ico'
}

const ICO_SIZES = [16, 32, 48, 256]

export function defaultImageConvertOutputPath(
  inputPath: string,
  format: ImageFormat,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_converted${EXT[format]}`)
}

async function toIco(inputPath: string, outputPath: string): Promise<void> {
  const normalized = await sharp(inputPath).rotate().png().toBuffer()
  const buffers: Buffer[] = []
  for (const size of ICO_SIZES) {
    const buf = await sharp(normalized)
      .resize(size, size, { fit: 'cover', position: 'centre' })
      .png()
      .toBuffer()
    buffers.push(buf)
  }

  const pngToIco = (await import('png-to-ico')).default
  const ico = await pngToIco(buffers)
  writeFileSync(outputPath, ico)
}

async function toBmp(inputPath: string, outputPath: string): Promise<void> {
  const { data, info } = await sharp(inputPath)
    .rotate()
    .ensureAlpha(0)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  if (info.channels < 3) {
    throw new Error('无法转换为 BMP：通道数不足')
  }

  // 若含 alpha 已被 removeAlpha；保证按 3 通道取
  let rgb = data
  if (info.channels > 3) {
    const out = Buffer.alloc(info.width * info.height * 3)
    for (let i = 0, j = 0; i < data.length; i += info.channels, j += 3) {
      out[j] = data[i]
      out[j + 1] = data[i + 1]
      out[j + 2] = data[i + 2]
    }
    rgb = out
  }

  writeFileSync(outputPath, encodeBmp24(info.width, info.height, rgb))
}

export async function convertImage(
  options: ImageConvertOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageConvertResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(10)

  if (options.format === 'ico') {
    await toIco(options.inputPath, options.outputPath)
  } else if (options.format === 'bmp') {
    await toBmp(options.inputPath, options.outputPath)
  } else {
    let pipeline = sharp(options.inputPath).rotate()
    if (options.format === 'jpg') {
      pipeline = pipeline.jpeg({ quality: 90, mozjpeg: true })
    } else if (options.format === 'png') {
      pipeline = pipeline.png({ compressionLevel: 6 })
    } else {
      pipeline = pipeline.webp({ quality: 90 })
    }
    if (signal?.aborted) throw new Error('任务已取消')
    onProgress(50)
    await pipeline.toFile(options.outputPath)
  }

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
