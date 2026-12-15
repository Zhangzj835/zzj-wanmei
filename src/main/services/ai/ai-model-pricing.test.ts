import { describe, expect, it } from 'vitest'
import {
  estimateAiCost,
  estimateTokensFromText,
  formatAiCostEstimate,
  lookupVendorPricing
} from '../../../shared/ai-model-pricing'

describe('ai-model-pricing', () => {
  it('estimates image cost by count and quality', () => {
    const pricing = lookupVendorPricing('openai', 'dall-e-3', 'image')
    const std = estimateAiCost(pricing, { images: 1, quality: 'standard' })
    const hd = estimateAiCost(pricing, { images: 1, quality: 'hd' })
    expect(std).toBeCloseTo(0.28)
    expect(hd).toBeGreaterThan(std!)
    expect(formatAiCostEstimate(std, pricing)).toMatch(/预估 ¥/)
  })

  it('estimates video cost by seconds and resolution', () => {
    const pricing = lookupVendorPricing('kling', 'kling-v4', 'video')
    const low = estimateAiCost(pricing, { seconds: 5, resolution: '720p' })
    const high = estimateAiCost(pricing, { seconds: 5, resolution: '4k' })
    expect(low).toBeCloseTo(5)
    expect(high).toBeCloseTo(17.5)
  })

  it('estimates chat tokens from text', () => {
    const pricing = lookupVendorPricing('deepseek', 'deepseek-chat', 'chat')
    const tokens = estimateTokensFromText('办公室久坐拉伸教程')
    const cost = estimateAiCost(pricing, { tokens })
    expect(tokens).toBeGreaterThan(800)
    expect(cost).toBeGreaterThan(0)
  })
})
