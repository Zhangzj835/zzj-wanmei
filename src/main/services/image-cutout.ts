import { existsSync, statSync, writeFileSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import sharp from 'sharp'
import type { ImageCutoutOptions, ImageCutoutResult } from '../../shared/types'

export function defaultImageCutoutOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_cutout.png`)
}

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

/** 从四角取样，洪水填充去除相近纯色背景 */
async function colorCutout(
  inputPath: string,
  outputPath: string,
  tolerance: number,
  onProgress: (percent: number) => void
): Promise<void> {
  const { data, info } = await sharp(inputPath)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const w = info.width
  const h = info.height
  const channels = info.channels
  if (channels < 4) throw new Error('无法处理该图片通道')

  const samples = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1]
  ] as const
  let sr = 0
  let sg = 0
  let sb = 0
  for (const [x, y] of samples) {
    const i = (y * w + x) * channels
    sr += data[i]
    sg += data[i + 1]
    sb += data[i + 2]
  }
  sr = Math.round(sr / 4)
  sg = Math.round(sg / 4)
  sb = Math.round(sb / 4)

  onProgress(30)
  const visited = new Uint8Array(w * h)
  const stack: number[] = []
  const pushIf = (x: number, y: number): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const idx = y * w + x
    if (visited[idx]) return
    const i = idx * channels
    if (colorDistance(data[i], data[i + 1], data[i + 2], sr, sg, sb) <= tolerance) {
      visited[idx] = 1
      stack.push(idx)
    }
  }

  for (const [x, y] of samples) pushIf(x, y)

  while (stack.length) {
    const idx = stack.pop()!
    const x = idx % w
    const y = Math.floor(idx / w)
    data[idx * channels + 3] = 0
    pushIf(x + 1, y)
    pushIf(x - 1, y)
    pushIf(x, y + 1)
    pushIf(x, y - 1)
  }

  onProgress(80)
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toFile(outputPath)
}

async function aiCutout(
  inputPath: string,
  outputPath: string,
  onProgress: (percent: number) => void
): Promise<void> {
  onProgress(15)
  let removeBackground: (src: string | Buffer | URL) => Promise<Blob>
  try {
    // Electron 友好 fork（jimp 替代嵌套 sharp）
    const mod = await import('@uptotec/background-removal-node')
    removeBackground = mod.removeBackground
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(`AI 抠图依赖加载失败：${detail}。可改用「纯色背景」模式。`)
  }

  onProgress(35)
  const blob = await removeBackground(inputPath)
  onProgress(85)
  const ab = await blob.arrayBuffer()
  writeFileSync(outputPath, Buffer.from(ab))
}

export async function cutoutImage(
  options: ImageCutoutOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageCutoutResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  if (signal?.aborted) throw new Error('任务已取消')

  onProgress(5)
  if (options.mode === 'ai') {
    await aiCutout(options.inputPath, options.outputPath, onProgress)
  } else {
    const tolerance = Math.max(0, Math.min(255, options.tolerance ?? 32))
    await colorCutout(options.inputPath, options.outputPath, tolerance, onProgress)
  }

  if (signal?.aborted) throw new Error('任务已取消')
  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
