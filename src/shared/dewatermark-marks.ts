import type {
  AiDewatermarkMark,
  AiDewatermarkPoint,
  AiDewatermarkRegion,
  AiDewatermarkRequest,
  DewatermarkQualityMode
} from './types'

const MIN_SIZE = 2

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  let r = deg % 360
  if (r > 180) r -= 360
  if (r <= -180) r += 360
  return r
}

export function pointsBounds(points: AiDewatermarkPoint[]): AiDewatermarkRegion | null {
  if (!points.length) return null
  let minX = points[0].x
  let minY = points[0].y
  let maxX = points[0].x
  let maxY = points[0].y
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(MIN_SIZE, maxX - minX),
    height: Math.max(MIN_SIZE, maxY - minY)
  }
}

export function markCenter(mark: AiDewatermarkMark): AiDewatermarkPoint {
  return { x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 }
}

export function isAxisAlignedRect(mark: AiDewatermarkMark): boolean {
  if (mark.kind !== 'rect') return false
  const rot = Math.abs(normalizeRotation(mark.rotation ?? 0))
  return rot < 0.5
}

export function canUseDelogoChain(marks: AiDewatermarkMark[]): boolean {
  return marks.length > 0 && marks.every(isAxisAlignedRect)
}

function rotatePoint(
  p: AiDewatermarkPoint,
  center: AiDewatermarkPoint,
  deg: number
): AiDewatermarkPoint {
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = p.x - center.x
  const dy = p.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos
  }
}

/**
 * 将任意标记（旋转矩形 / 铅笔）转为轴对齐包围盒，供快速 delogo 使用。
 * removelogo 逐帧修复极慢，长视频会长时间停在编码阶段。
 */
export function markToDelogoRegion(
  mark: AiDewatermarkMark,
  mediaWidth?: number,
  mediaHeight?: number
): AiDewatermarkRegion | null {
  let region: AiDewatermarkRegion | null = null

  if (mark.kind === 'pencil' && mark.points && mark.points.length >= 2) {
    const rot = normalizeRotation(mark.rotation ?? 0)
    const c = markCenter(mark)
    const pts =
      Math.abs(rot) < 0.5 ? mark.points : mark.points.map((p) => rotatePoint(p, c, rot))
    const bounds = pointsBounds(pts)
    if (!bounds) return null
    const pad = Math.max(1, Math.round((mark.strokeWidth || 12) / 2))
    region = {
      x: bounds.x - pad,
      y: bounds.y - pad,
      width: bounds.width + pad * 2,
      height: bounds.height + pad * 2
    }
  } else if (isAxisAlignedRect(mark)) {
    region = { x: mark.x, y: mark.y, width: mark.width, height: mark.height }
  } else {
    const c = markCenter(mark)
    const rot = normalizeRotation(mark.rotation ?? 0)
    const corners = [
      { x: mark.x, y: mark.y },
      { x: mark.x + mark.width, y: mark.y },
      { x: mark.x, y: mark.y + mark.height },
      { x: mark.x + mark.width, y: mark.y + mark.height }
    ].map((p) => rotatePoint(p, c, rot))
    region = pointsBounds(corners)
  }

  if (!region) return null
  return clampRegion(region, mediaWidth, mediaHeight)
}

/**
 * FFmpeg delogo（show=0）需要四周至少留 1px，否则报
 * "Logo area is outside of the frame"。
 */
const DELOGO_MARGIN = 1

export function clampRegion(
  region: AiDewatermarkRegion,
  mediaWidth?: number,
  mediaHeight?: number
): AiDewatermarkRegion | null {
  let { x, y, width, height } = region
  x = Math.round(x)
  y = Math.round(y)
  width = Math.round(width)
  height = Math.round(height)

  const maxW = mediaWidth != null && mediaWidth > 0 ? mediaWidth : null
  const maxH = mediaHeight != null && mediaHeight > 0 ? mediaHeight : null

  if (maxW != null) {
    const innerW = maxW - DELOGO_MARGIN * 2
    if (innerW < MIN_SIZE) return null
    x = clamp(x, DELOGO_MARGIN, maxW - DELOGO_MARGIN - MIN_SIZE)
    width = clamp(width, MIN_SIZE, maxW - DELOGO_MARGIN - x)
  } else {
    x = Math.max(DELOGO_MARGIN, x)
    width = Math.max(MIN_SIZE, width)
  }

  if (maxH != null) {
    const innerH = maxH - DELOGO_MARGIN * 2
    if (innerH < MIN_SIZE) return null
    y = clamp(y, DELOGO_MARGIN, maxH - DELOGO_MARGIN - MIN_SIZE)
    height = clamp(height, MIN_SIZE, maxH - DELOGO_MARGIN - y)
  } else {
    y = Math.max(DELOGO_MARGIN, y)
    height = Math.max(MIN_SIZE, height)
  }

  // 偶数宽高更稳；减小尺寸避免再次越界
  if (width % 2) width -= 1
  if (height % 2) height -= 1
  if (width < MIN_SIZE || height < MIN_SIZE) return null

  if (maxW != null && x + width > maxW - DELOGO_MARGIN) {
    width = maxW - DELOGO_MARGIN - x
    if (width % 2) width -= 1
  }
  if (maxH != null && y + height > maxH - DELOGO_MARGIN) {
    height = maxH - DELOGO_MARGIN - y
    if (height % 2) height -= 1
  }
  if (width < MIN_SIZE || height < MIN_SIZE) return null

  return { x, y, width, height }
}

export function marksToDelogoRegions(
  marks: AiDewatermarkMark[],
  mediaWidth?: number,
  mediaHeight?: number
): AiDewatermarkRegion[] {
  const out: AiDewatermarkRegion[] = []
  for (const mark of marks) {
    const r = markToDelogoRegion(mark, mediaWidth, mediaHeight)
    if (r) out.push(r)
  }
  return out
}

export function resolveDewatermarkQualityMode(
  req: Pick<AiDewatermarkRequest, 'qualityMode' | 'preferAiInpaint'>
): DewatermarkQualityMode {
  if (req.qualityMode === 'fast' || req.qualityMode === 'quality' || req.qualityMode === 'ai') {
    return req.qualityMode
  }
  if (req.preferAiInpaint) return 'ai'
  return 'fast'
}

/** 多标记并集 AABB，可选扩边（像素），供 LaMa 裁窗 */
export function unionExpandedRegion(
  regions: AiDewatermarkRegion[],
  mediaWidth: number,
  mediaHeight: number,
  pad = 32
): AiDewatermarkRegion | null {
  if (!regions.length) return null
  let minX = regions[0].x
  let minY = regions[0].y
  let maxX = regions[0].x + regions[0].width
  let maxY = regions[0].y + regions[0].height
  for (let i = 1; i < regions.length; i++) {
    const r = regions[i]
    minX = Math.min(minX, r.x)
    minY = Math.min(minY, r.y)
    maxX = Math.max(maxX, r.x + r.width)
    maxY = Math.max(maxY, r.y + r.height)
  }
  minX = Math.floor(minX - pad)
  minY = Math.floor(minY - pad)
  maxX = Math.ceil(maxX + pad)
  maxY = Math.ceil(maxY + pad)
  minX = clamp(minX, 0, Math.max(0, mediaWidth - MIN_SIZE))
  minY = clamp(minY, 0, Math.max(0, mediaHeight - MIN_SIZE))
  maxX = clamp(maxX, minX + MIN_SIZE, mediaWidth)
  maxY = clamp(maxY, minY + MIN_SIZE, mediaHeight)
  let width = maxX - minX
  let height = maxY - minY
  if (width % 2) width -= 1
  if (height % 2) height -= 1
  if (width < MIN_SIZE || height < MIN_SIZE) return null
  return { x: minX, y: minY, width, height }
}

export function normalizeDewatermarkMarks(
  req: Pick<AiDewatermarkRequest, 'marks' | 'region'>
): AiDewatermarkMark[] {
  if (Array.isArray(req.marks) && req.marks.length > 0) {
    return req.marks
      .map((m, i) => sanitizeMark(m, i))
      .filter((m): m is AiDewatermarkMark => m != null)
  }
  if (req.region) {
    const m = sanitizeMark(
      {
        id: 'legacy-region',
        kind: 'rect',
        x: req.region.x,
        y: req.region.y,
        width: req.region.width,
        height: req.region.height,
        rotation: 0
      },
      0
    )
    return m ? [m] : []
  }
  return []
}

function sanitizeMark(raw: AiDewatermarkMark, index: number): AiDewatermarkMark | null {
  const kind = raw.kind === 'pencil' ? 'pencil' : 'rect'
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `mark-${index}`
  const rotation = normalizeRotation(Number(raw.rotation) || 0)

  if (kind === 'pencil') {
    const points = (raw.points ?? [])
      .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    if (points.length < 2) return null
    const bounds = pointsBounds(points)
    if (!bounds) return null
    const strokeWidth = Math.max(2, Math.round(Number(raw.strokeWidth) || 12))
    return {
      id,
      kind: 'pencil',
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      rotation,
      points,
      strokeWidth
    }
  }

  const x = Number(raw.x)
  const y = Number(raw.y)
  const width = Number(raw.width)
  const height = Number(raw.height)
  if (![x, y, width, height].every(Number.isFinite)) return null
  if (width < MIN_SIZE || height < MIN_SIZE) return null
  return {
    id,
    kind: 'rect',
    x,
    y,
    width,
    height,
    rotation
  }
}

export function buildDelogoFilterFromRegions(regions: AiDewatermarkRegion[]): string {
  return regions
    .map((r) => {
      const x = Math.max(0, Math.round(r.x))
      const y = Math.max(0, Math.round(r.y))
      const w = Math.max(MIN_SIZE, Math.round(r.width))
      const h = Math.max(MIN_SIZE, Math.round(r.height))
      return `delogo=x=${x}:y=${y}:w=${w}:h=${h}:show=0`
    })
    .join(',')
}

/** @deprecated 请用 marksToDelogoRegions + buildDelogoFilterFromRegions */
export function buildDelogoFilter(marks: AiDewatermarkMark[]): string {
  return buildDelogoFilterFromRegions(
    marks.filter(isAxisAlignedRect).map((m) => ({
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height
    }))
  )
}

/** 生成 removelogo 用 SVG 掩码（白=水印区，黑=保留） */
export function marksToMaskSvg(
  marks: AiDewatermarkMark[],
  mediaWidth: number,
  mediaHeight: number
): string {
  const w = Math.max(1, Math.round(mediaWidth))
  const h = Math.max(1, Math.round(mediaHeight))
  const shapes: string[] = []

  for (const mark of marks) {
    if (mark.kind === 'pencil' && mark.points && mark.points.length >= 2) {
      const stroke = Math.max(2, Math.round(mark.strokeWidth || 12))
      const pts = mark.points.map((p) => `${round1(p.x)},${round1(p.y)}`).join(' ')
      const c = markCenter(mark)
      const rot = normalizeRotation(mark.rotation ?? 0)
      const transform = rot ? ` transform="rotate(${round1(rot)} ${round1(c.x)} ${round1(c.y)})"` : ''
      shapes.push(
        `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"${transform}/>`
      )
      continue
    }

    const cx = mark.x + mark.width / 2
    const cy = mark.y + mark.height / 2
    const rot = normalizeRotation(mark.rotation ?? 0)
    const transform = rot ? ` transform="rotate(${round1(rot)} ${round1(cx)} ${round1(cy)})"` : ''
    shapes.push(
      `<rect x="${round1(mark.x)}" y="${round1(mark.y)}" width="${round1(mark.width)}" height="${round1(mark.height)}" fill="#fff"${transform}/>`
    )
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<rect width="${w}" height="${h}" fill="#000"/>`,
    ...shapes,
    '</svg>'
  ].join('')
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export function thinPoints(
  points: AiDewatermarkPoint[],
  minDist = 2
): AiDewatermarkPoint[] {
  if (points.length <= 2) return points
  const out: AiDewatermarkPoint[] = [points[0]]
  const min2 = minDist * minDist
  for (let i = 1; i < points.length; i++) {
    const prev = out[out.length - 1]
    const cur = points[i]
    const dx = cur.x - prev.x
    const dy = cur.y - prev.y
    if (dx * dx + dy * dy >= min2) out.push(cur)
  }
  const last = points[points.length - 1]
  const tail = out[out.length - 1]
  if (tail.x !== last.x || tail.y !== last.y) out.push(last)
  return out
}
