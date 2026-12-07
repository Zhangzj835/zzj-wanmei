import { describe, expect, it } from 'vitest'
import { estimateCost } from './billing.js'
import type { AiModel } from '@prisma/client'

function model(partial: Partial<AiModel> & Pick<AiModel, 'unitPrice' | 'unitType'>): AiModel {
  return {
    id: '1',
    modelId: 'm',
    label: 'm',
    capability: 'chat',
    upstreamProvider: 'openai',
    upstreamModel: 'x',
    enabled: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial
  }
}

describe('estimateCost', () => {
  it('per_1k_tokens', () => {
    expect(estimateCost(model({ unitPrice: 2, unitType: 'per_1k_tokens' }), { tokens: 2500 })).toBe(5)
  })
  it('per_image', () => {
    expect(estimateCost(model({ unitPrice: 20, unitType: 'per_image' }), { images: 3 })).toBe(60)
  })
  it('per_second_video', () => {
    expect(estimateCost(model({ unitPrice: 50, unitType: 'per_second_video' }), { seconds: 5 })).toBe(250)
  })
})
