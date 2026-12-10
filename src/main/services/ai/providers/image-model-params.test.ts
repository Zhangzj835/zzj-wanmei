import { describe, expect, it } from 'vitest'
import type { AiImageModelParams } from '../../../../shared/types'
import { listModelsForCapabilitySync } from './index'
import { volcengineProvider } from './volcengine'

describe('image model catalog params', () => {
  it('exposes per-vendor size / ref capabilities', () => {
    const models = listModelsForCapabilitySync('image')
    const seedream55 = models.find((m) => m.id.includes('seedream-5-5'))
    const seedream40 = models.find((m) => m.id.includes('seedream-4-0'))
    const dalle = models.find((m) => m.id === 'openai:dall-e-3')
    const flux = models.find((m) => m.id.includes('FLUX.1-schnell'))
    const wanx = models.find((m) => m.id === 'dashscope:wanx-v1')

    expect(seedream55?.description).toBeTruthy()
    expect(seedream55?.features?.length).toBeGreaterThan(0)
    const s55 = seedream55?.params as AiImageModelParams
    expect(s55.maxReferenceImages).toBe(10)
    expect(s55.n.max).toBe(1)
    expect(s55.sizes.some((x) => x.id === '2K')).toBe(true)
    expect(s55.transparentBackground).toBe(true)

    const s40 = seedream40?.params as AiImageModelParams
    expect(s40.maxReferenceImages).toBe(14)
    expect(s40.n.max).toBe(4)
    expect(s40.sizes.some((x) => x.id === '4K')).toBe(true)

    const d = dalle?.params as AiImageModelParams
    expect(d.n.max).toBe(1)
    expect(d.maxReferenceImages ?? 0).toBe(0)
    expect(d.qualities?.some((q) => q.id === 'hd')).toBe(true)

    const f = flux?.params as AiImageModelParams
    expect(f.sizeField).toBe('image_size')
    expect(f.n.max).toBe(4)

    const w = wanx?.params as AiImageModelParams
    expect(w.maxReferenceImages).toBe(1)
    expect(w.refModes?.length).toBeGreaterThan(0)
    expect(w.sizes.some((x) => x.id === '1280x720')).toBe(true)
  })

  it('keeps Seedream models in volcengine image catalog', () => {
    const ids = (volcengineProvider.modelCatalog?.image || []).map((m) => m.id)
    expect(ids).toContain('doubao-seedream-5-5-261028')
    expect(ids).toContain('doubao-seedream-4-0-260415')
  })
})
