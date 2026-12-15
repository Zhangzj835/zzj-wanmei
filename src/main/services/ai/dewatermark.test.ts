import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => join('/tmp/wanmei-test', name),
    isPackaged: false
  },
  BrowserWindow: { fromWebContents: () => null }
}))

import {
  buildDelogoFilterFromRegions,
  canUseDelogoChain,
  markToDelogoRegion,
  marksToDelogoRegions,
  marksToMaskSvg,
  normalizeDewatermarkMarks,
  normalizeRotation,
  pointsBounds,
  resolveDewatermarkQualityMode,
  thinPoints,
  unionExpandedRegion
} from '../../../shared/dewatermark-marks'
import { defaultDewatermarkOutputPath } from './dewatermark'
import { removelogoFilterRelative } from './dewatermark-mask'

describe('dewatermark paths', () => {
  it('appends _dewatermark suffix', () => {
    expect(defaultDewatermarkOutputPath('C:/media/clip.mp4')).toMatch(/clip_dewatermark\.mp4$/)
    expect(defaultDewatermarkOutputPath('C:/media/pic.png', 'D:/out')).toBe(
      join('D:/out', 'pic_dewatermark.png')
    )
  })
})

describe('dewatermark marks', () => {
  it('normalizes legacy region into a rect mark', () => {
    const marks = normalizeDewatermarkMarks({
      region: { x: 10, y: 20, width: 100, height: 40 }
    })
    expect(marks).toHaveLength(1)
    expect(marks[0]).toMatchObject({
      kind: 'rect',
      x: 10,
      y: 20,
      width: 100,
      height: 40
    })
  })

  it('prefers marks over region', () => {
    const marks = normalizeDewatermarkMarks({
      region: { x: 1, y: 1, width: 10, height: 10 },
      marks: [
        {
          id: 'a',
          kind: 'rect',
          x: 5,
          y: 5,
          width: 50,
          height: 20,
          rotation: 15
        }
      ]
    })
    expect(marks).toHaveLength(1)
    expect(marks[0].id).toBe('a')
    expect(marks[0].rotation).toBe(15)
  })

  it('builds chained delogo from regions', () => {
    const filter = buildDelogoFilterFromRegions([
      { x: 10, y: 10, width: 80, height: 30 },
      { x: 200, y: 20, width: 60, height: 24 }
    ])
    expect(filter).toBe(
      'delogo=x=10:y=10:w=80:h=30:show=0,delogo=x=200:y=20:w=60:h=24:show=0'
    )
  })

  it('converts rotated rect and pencil to AABB for delogo', () => {
    const rotated = markToDelogoRegion(
      { id: '1', kind: 'rect', x: 40, y: 40, width: 40, height: 20, rotation: 90 },
      200,
      200
    )
    expect(rotated).not.toBeNull()
    expect(rotated!.width).toBeGreaterThanOrEqual(18)
    expect(rotated!.height).toBeGreaterThanOrEqual(38)

    const pencil = markToDelogoRegion(
      {
        id: '2',
        kind: 'pencil',
        x: 0,
        y: 0,
        width: 20,
        height: 0,
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 }
        ],
        strokeWidth: 8
      },
      100,
      100
    )
    // pointsBounds 对共线点至少给 2px 高，再加笔宽半宽 padding
    expect(pencil).toEqual({ x: 6, y: 6, width: 28, height: 10 })
  })

  it('keeps delogo region inside frame with 1px margin', () => {
    const edge = markToDelogoRegion(
      { id: 'e', kind: 'rect', x: 0, y: 0, width: 720, height: 80 },
      720,
      1280
    )
    expect(edge).not.toBeNull()
    expect(edge!.x).toBeGreaterThanOrEqual(1)
    expect(edge!.y).toBeGreaterThanOrEqual(1)
    expect(edge!.x + edge!.width).toBeLessThanOrEqual(719)
    expect(edge!.y + edge!.height).toBeLessThanOrEqual(1279)

    const overflow = markToDelogoRegion(
      { id: 'o', kind: 'rect', x: 700, y: 1260, width: 40, height: 40 },
      720,
      1280
    )
    expect(overflow).not.toBeNull()
    expect(overflow!.x + overflow!.width).toBeLessThanOrEqual(719)
    expect(overflow!.y + overflow!.height).toBeLessThanOrEqual(1279)
  })

  it('marksToDelogoRegions covers mixed marks', () => {
    const regions = marksToDelogoRegions(
      [
        { id: '1', kind: 'rect', x: 10, y: 10, width: 40, height: 20 },
        {
          id: '2',
          kind: 'pencil',
          x: 50,
          y: 50,
          width: 10,
          height: 10,
          points: [
            { x: 50, y: 50 },
            { x: 60, y: 60 }
          ],
          strokeWidth: 4
        }
      ],
      720,
      1280
    )
    expect(regions.length).toBe(2)
    expect(canUseDelogoChain([{ id: '1', kind: 'rect', x: 0, y: 0, width: 10, height: 10 }])).toBe(
      true
    )
  })

  it('renders mask svg with rotated rect and pencil', () => {
    const svg = marksToMaskSvg(
      [
        { id: 'r', kind: 'rect', x: 10, y: 10, width: 40, height: 20, rotation: 45 },
        {
          id: 'p',
          kind: 'pencil',
          x: 0,
          y: 0,
          width: 20,
          height: 20,
          points: [
            { x: 0, y: 0 },
            { x: 20, y: 20 }
          ],
          strokeWidth: 6
        }
      ],
      100,
      80
    )
    expect(svg).toContain('width="100"')
    expect(svg).toContain('polyline')
  })

  it('normalizes rotation into (-180, 180]', () => {
    expect(normalizeRotation(190)).toBe(-170)
    expect(normalizeRotation(-190)).toBe(170)
  })

  it('computes bounds and thins points', () => {
    expect(
      pointsBounds([
        { x: 2, y: 5 },
        { x: 10, y: 1 }
      ])
    ).toEqual({ x: 2, y: 1, width: 8, height: 4 })
    const thin = thinPoints(
      [
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
        { x: 3, y: 0 }
      ],
      2
    )
    expect(thin).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 }
    ])
  })

  it('resolves qualityMode with preferAiInpaint fallback', () => {
    expect(resolveDewatermarkQualityMode({})).toBe('fast')
    expect(resolveDewatermarkQualityMode({ qualityMode: 'quality' })).toBe('quality')
    expect(resolveDewatermarkQualityMode({ qualityMode: 'ai' })).toBe('ai')
    expect(resolveDewatermarkQualityMode({ preferAiInpaint: true })).toBe('ai')
    expect(resolveDewatermarkQualityMode({ qualityMode: 'fast', preferAiInpaint: true })).toBe(
      'fast'
    )
  })

  it('unions expanded regions for LaMa crop window', () => {
    const u = unionExpandedRegion(
      [
        { x: 10, y: 10, width: 40, height: 20 },
        { x: 100, y: 50, width: 30, height: 30 }
      ],
      720,
      480,
      8
    )
    expect(u).not.toBeNull()
    expect(u!.x).toBeLessThanOrEqual(10)
    expect(u!.y).toBeLessThanOrEqual(10)
    expect(u!.x + u!.width).toBeGreaterThanOrEqual(130)
    expect(u!.y + u!.height).toBeGreaterThanOrEqual(80)
  })

  it('builds removelogo relative filter', () => {
    expect(removelogoFilterRelative('mask.png')).toBe('removelogo=mask.png')
  })
})
