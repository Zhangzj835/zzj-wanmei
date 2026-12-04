import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type {
  ImageLogoWatermarkOptions,
  ImageLogoWatermarkResult
} from '../../shared/types'

export function defaultImageLogoWatermarkOutputPath(
  inputPath: string,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_logo_wm${ext}`)
}

async function applyOpacity(logoBuf: Buffer, opacity: number): Promise<Buffer> {
  if (opacity >= 0.999) return logoBuf
  const { data, info } = await sharp(logoBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (let i = 3; i < data.length; i += 4) {
    data[i] = Math.round(data[i] * opacity)
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer()
}

export async function logoWatermarkImage(
  options: ImageLogoWatermarkOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageLogoWatermarkResult> {
  if (!existsSync(options.inputPath)) throw new Error('输入文件不存在')
  if (!existsSync(options.logoPath)) throw new Error('Logo 文件不存在')
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(10)
  const baseMeta = await sharp(options.inputPath).rotate().metadata()
  const bw = baseMeta.width || 0
  const bh = baseMeta.height || 0
  if (!bw || !bh) throw new Error('无法读取底图尺寸')

  const scalePercent = Math.max(1, Math.min(100, options.scalePercent || 20))
  const targetW = Math.max(1, Math.round((bw * scalePercent) / 100))
  const opacity = Math.max(0, Math.min(1, options.opacity))
  const margin = Math.max(0, Math.round(options.margin ?? 16))

  onProgress(30)
  const resizedLogo = await sharp(options.logoPath)
    .rotate()
    .ensureAlpha()
    .resize({ width: targetW, withoutEnlargement: false })
    .png()
    .toBuffer()

  const logoBuf = await applyOpacity(resizedLogo, opacity)

  const logoMeta = await sharp(logoBuf).metadata()
  const lw = logoMeta.width || targetW
  const lh = logoMeta.height || targetW
  const pos = options.position

  let left = margin
  let top = margin
  if (pos === 'tc' || pos === 'mc' || pos === 'bc') {
    left = Math.round((bw - lw) / 2)
  } else if (pos === 'tr' || pos === 'mr' || pos === 'br') {
    left = Math.max(0, bw - lw - margin)
  }

  if (pos === 'ml' || pos === 'mc' || pos === 'mr') {
    top = Math.round((bh - lh) / 2)
  } else if (pos === 'bl' || pos === 'bc' || pos === 'br') {
    top = Math.max(0, bh - lh - margin)
  }

  onProgress(60)
  if (signal?.aborted) throw new Error('任务已取消')

  await sharp(options.inputPath)
    .rotate()
    .composite([{ input: logoBuf, left, top, blend: 'over' }])
    .toFile(options.outputPath)

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
