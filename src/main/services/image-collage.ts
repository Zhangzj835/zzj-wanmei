import { existsSync, statSync } from 'fs'
import { basename, dirname, join } from 'path'
import sharp from 'sharp'
import type { ImageCollageOptions, ImageCollageResult } from '../../shared/types'

export function defaultImageCollageOutputPath(
  inputPaths: string[],
  outputDir?: string
): string {
  const first = inputPaths[0]
  const dir = outputDir || (first ? dirname(first) : process.cwd())
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return join(dir, `collage_${stamp}.jpg`)
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '').trim()
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h
  const n = Number.parseInt(full || 'FFFFFF', 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

async function loadCell(
  path: string,
  cellMaxEdge: number
): Promise<{ buf: Buffer; width: number; height: number }> {
  let pipeline = sharp(path).rotate()
  if (cellMaxEdge > 0) {
    pipeline = pipeline.resize({
      width: cellMaxEdge,
      height: cellMaxEdge,
      fit: 'inside',
      withoutEnlargement: true
    })
  }
  const buf = await pipeline.jpeg({ quality: 92 }).toBuffer()
  const meta = await sharp(buf).metadata()
  return { buf, width: meta.width || 1, height: meta.height || 1 }
}

export async function collageImages(
  options: ImageCollageOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ImageCollageResult> {
  const paths = options.inputPaths.filter((p) => p)
  if (paths.length < 2) throw new Error('拼图至少需要 2 张图片')
  for (const p of paths) {
    if (!existsSync(p)) throw new Error(`文件不存在：${basename(p)}`)
  }
  if (signal?.aborted) throw new Error('任务已取消')

  const gap = Math.max(0, Math.round(options.gap ?? 8))
  const bg = parseHexColor(options.background || '#FFFFFF')
  const cellMaxEdge = options.cellMaxEdge === 0 ? 0 : (options.cellMaxEdge ?? 800)

  onProgress(5)
  const cells: Array<{ buf: Buffer; width: number; height: number }> = []
  for (let i = 0; i < paths.length; i++) {
    if (signal?.aborted) throw new Error('任务已取消')
    cells.push(await loadCell(paths[i], cellMaxEdge))
    onProgress(5 + Math.round(((i + 1) / paths.length) * 50))
  }

  let canvasW = 0
  let canvasH = 0
  const placements: Array<{ input: Buffer; left: number; top: number }> = []

  if (options.layout === 'horizontal') {
    const rowH = Math.max(...cells.map((c) => c.height))
    let x = gap
    for (const c of cells) {
      const top = gap + Math.floor((rowH - c.height) / 2)
      placements.push({ input: c.buf, left: x, top })
      x += c.width + gap
    }
    canvasW = x
    canvasH = rowH + gap * 2
  } else if (options.layout === 'vertical') {
    const colW = Math.max(...cells.map((c) => c.width))
    let y = gap
    for (const c of cells) {
      const left = gap + Math.floor((colW - c.width) / 2)
      placements.push({ input: c.buf, left, top: y })
      y += c.height + gap
    }
    canvasW = colW + gap * 2
    canvasH = y
  } else {
    const cols = Math.max(1, options.columns || Math.ceil(Math.sqrt(cells.length)))
    const rows = Math.ceil(cells.length / cols)
    const colWidths: number[] = Array.from({ length: cols }, () => 0)
    const rowHeights: number[] = Array.from({ length: rows }, () => 0)
    cells.forEach((c, i) => {
      const r = Math.floor(i / cols)
      const col = i % cols
      colWidths[col] = Math.max(colWidths[col], c.width)
      rowHeights[r] = Math.max(rowHeights[r], c.height)
    })
    const colLeft: number[] = []
    let x = gap
    for (let c = 0; c < cols; c++) {
      colLeft.push(x)
      x += colWidths[c] + gap
    }
    canvasW = x
    const rowTop: number[] = []
    let y = gap
    for (let r = 0; r < rows; r++) {
      rowTop.push(y)
      y += rowHeights[r] + gap
    }
    canvasH = y

    cells.forEach((c, i) => {
      const r = Math.floor(i / cols)
      const col = i % cols
      const left = colLeft[col] + Math.floor((colWidths[col] - c.width) / 2)
      const top = rowTop[r] + Math.floor((rowHeights[r] - c.height) / 2)
      placements.push({ input: c.buf, left, top })
    })
  }

  onProgress(70)
  if (signal?.aborted) throw new Error('任务已取消')

  const info = await sharp({
    create: {
      width: Math.max(1, canvasW),
      height: Math.max(1, canvasH),
      channels: 3,
      background: bg
    }
  })
    .composite(placements)
    .jpeg({ quality: 92 })
    .toFile(options.outputPath)

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    width: info.width,
    height: info.height
  }
}
