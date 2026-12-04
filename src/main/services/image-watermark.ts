import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type {
  ImageWatermarkOptions,
  ImageWatermarkResult,
  WatermarkPosition
} from '../../shared/types'

const GRAVITY: Record<WatermarkPosition, string> = {
  tl: 'northwest',
  tc: 'north',
  tr: 'northeast',
  ml: 'west',
  mc: 'centre',
  mr: 'east',
  bl: 'southwest',
  bc: 'south',
  br: 'southeast'
}

export function defaultImageWatermarkOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.jpg'
  return join(dir, `${name}_watermark${ext}`)
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildTextSvg(
  text: string,
  fontSize: number,
  color: string,
  opacity: number
): Buffer {
  const safe = escapeXml(text)
  const approxWidth = Math.max(fontSize * 2, Math.ceil(fontSize * safe.length * 0.7) + fontSize)
  const approxHeight = Math.ceil(fontSize * 1.6)
  const op = Math.max(0, Math.min(1, opacity))

  const svg = `<svg width="${approxWidth}" height="${approxHeight}" xmlns="http://www.w3.org/2000/svg">
  <style>
    .wm {
      fill: ${color};
      fill-opacity: ${op};
      font-size: ${fontSize}px;
      font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif;
      font-weight: 600;
    }
  </style>
  <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" class="wm">${safe}</text>
</svg>`

  return Buffer.from(svg)
}

export async function watermarkImage(
  options: ImageWatermarkOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageWatermarkResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  const text = options.text?.trim()
  if (!text) {
    throw new Error('请输入水印文字')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(10)
  const svg = buildTextSvg(text, options.fontSize, options.color, options.opacity)
  const gravity = GRAVITY[options.position] || 'southeast'

  onProgress(40)
  await sharp(options.inputPath)
    .rotate()
    .composite([
      {
        input: svg,
        gravity,
        blend: 'over'
      }
    ])
    .toFile(options.outputPath)

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
