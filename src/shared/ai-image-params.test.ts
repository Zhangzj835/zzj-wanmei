import { describe, expect, it } from 'vitest'
import {
  DEFAULT_NEGATIVE_PROMPT,
  supportsNegativePrompt
} from './ai-image-params'

describe('DEFAULT_NEGATIVE_PROMPT', () => {
  it('includes common quality / anatomy negatives', () => {
    expect(DEFAULT_NEGATIVE_PROMPT).toMatch(/lowres/)
    expect(DEFAULT_NEGATIVE_PROMPT).toMatch(/bad hands/)
    expect(DEFAULT_NEGATIVE_PROMPT).toMatch(/watermark/)
    expect(DEFAULT_NEGATIVE_PROMPT.length).toBeGreaterThan(40)
  })

  it('supportsNegativePrompt respects model flag', () => {
    expect(supportsNegativePrompt({ negativePrompt: true } as never)).toBe(true)
    expect(supportsNegativePrompt({ negativePrompt: false } as never)).toBe(false)
    expect(supportsNegativePrompt(undefined)).toBe(true)
  })
})
