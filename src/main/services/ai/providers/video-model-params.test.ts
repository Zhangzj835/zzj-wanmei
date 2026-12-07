import { describe, expect, it } from 'vitest'
import { listModelsForCapabilitySync } from './index'
import { dashscopeVideoSize, dashscopeProvider } from './dashscope'
import { klingProvider } from './kling'

describe('listModelsForCapability video params', () => {
  it('attaches params from catalog models', () => {
    const models = listModelsForCapabilitySync('video')
    const seedance = models.find((m) => m.id.includes('doubao-seedance-2-5-260628'))
    expect(seedance?.params?.resolutions).toContain('720p')
    expect(seedance?.params?.inputModes).toContain('omni')

    const kling = models.find((m) => m.id === 'kling:kling-v2-6')
    expect(kling?.params?.modes?.some((x) => x.id === 'pro')).toBe(true)
    expect(kling?.params?.inputModes).toEqual(['text', 'first_frame'])

    const wanI2v = models.find((m) => m.id === 'dashscope:wanx2.1-i2v-turbo')
    expect(wanI2v?.params?.inputModes).toEqual(['first_frame'])
    expect(wanI2v?.params?.resolutions).toContain('720P')
  })
})

describe('dashscopeVideoSize', () => {
  it('maps resolution tier and aspect to pixel size', () => {
    expect(dashscopeVideoSize('16:9', '720P')).toBe('1280*720')
    expect(dashscopeVideoSize('9:16', '1080P')).toBe('1080*1920')
    expect(dashscopeVideoSize('1:1', '480P')).toBe('624*624')
  })

  it('lists both t2v and i2v models', () => {
    const ids = (dashscopeProvider.modelCatalog?.video || []).map((m) => m.id)
    expect(ids).toContain('wan2.6-t2v')
    expect(ids).toContain('wan2.6-i2v')
  })
})

describe('kling catalog params', () => {
  it('exposes std/pro modes', () => {
    const v26 = (klingProvider.modelCatalog?.video || []).find((m) => m.id === 'kling-v2-6')
    expect(v26?.params?.durationSec).toEqual({ min: 5, max: 10, default: 5 })
    expect(v26?.params?.modes?.map((m) => m.id)).toEqual(['std', 'pro'])
  })
})
