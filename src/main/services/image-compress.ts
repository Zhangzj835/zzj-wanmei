import { copyFileSync, existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageCompressOptions, ImageCompressResult } from '../../shared/types'

type OutKind = 'jpeg' | 'png' | 'webp'

function detectKind(inputPath: string, format?: string): OutKind {
  const f = (format || extname(inputPath).slice(1)).toLowerCase()
  if (f === 'png') return 'png'
  if (f === 'webp') return 'webp'
  return 'jpeg'
}

function outputExt(kind: OutKind): string {
  if (kind === 'png') return '.png'
  if (kind === 'webp') return '.webp'
  return '.jpg'
}

export function defaultImageCompressOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const kind = detectKind(inputPath)
  return join(dir, `${name}_compressed${outputExt(kind)}`)
}

async function encodeAtQuality(
  inputPath: string,
  outputPath: string,
  kind: OutKind,
  quality: number
): Promise<number> {
  let pipeline = sharp(inputPath).rotate()
  const q = Math.max(1, Math.min(100, Math.round(quality)))
  if (kind === 'png') {
    pipeline = pipeline.png({
      compressionLevel: Math.round(((100 - q) / 100) * 9),
      quality: q,
      effort: 7
    })
  } else if (kind === 'webp') {
    pipeline = pipeline.webp({ quality: q })
  } else {
    pipeline = pipeline.jpeg({ quality: q, mozjpeg: true })
  }
  await pipeline.toFile(outputPath)
  return statSync(outputPath).size
}

export async function compressImage(
  options: ImageCompressOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageCompressResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  const sizeBefore = statSync(options.inputPath).size
  const meta = await sharp(options.inputPath).metadata()
  let kind = detectKind(options.inputPath, meta.format)

  onProgress(5)

  let outputPath = options.outputPath

  if (options.maxSizeMB && options.maxSizeMB > 0) {
    const targetBytes = options.maxSizeMB * 1024 * 1024
    if (sizeBefore <= targetBytes) {
      copyFileSync(options.inputPath, outputPath)
      onProgress(100)
      return {
        outputPath,
        sizeBefore,
        sizeAfter: sizeBefore,
        compressed: false,
        quality: 100
      }
    }

    // PNG 体积目标难以压到很小：改用 jpeg 编码
    if (kind === 'png') {
      kind = 'jpeg'
      const dir = dirname(outputPath)
      const name = basename(outputPath, extname(outputPath))
      outputPath = join(dir, `${name}.jpg`)
    }

    let lo = 1
    let hi = 95
    let bestQ = 60
    let bestSize = Number.POSITIVE_INFINITY
    let iter = 0

    while (lo <= hi && iter < 10) {
      if (signal?.aborted) throw new Error('任务已取消')
      const mid = Math.floor((lo + hi) / 2)
      const size = await encodeAtQuality(options.inputPath, outputPath, kind, mid)
      iter++
      onProgress(10 + iter * 8)
      if (size <= targetBytes) {
        bestQ = mid
        bestSize = size
        lo = mid + 1
      } else {
        hi = mid - 1
        if (size < bestSize) {
          bestSize = size
          bestQ = mid
        }
      }
    }

    // 用最佳质量再写一次，确保文件是最终选择
    const sizeAfter = await encodeAtQuality(options.inputPath, outputPath, kind, bestQ)
    onProgress(100)
    return {
      outputPath,
      sizeBefore,
      sizeAfter,
      compressed: true,
      quality: bestQ
    }
  }

  const quality = options.quality ?? 80
  if (signal?.aborted) throw new Error('任务已取消')
  onProgress(40)
  const sizeAfter = await encodeAtQuality(options.inputPath, outputPath, kind, quality)
  onProgress(100)
  return {
    outputPath,
    sizeBefore,
    sizeAfter,
    compressed: sizeAfter < sizeBefore,
    quality
  }
}
