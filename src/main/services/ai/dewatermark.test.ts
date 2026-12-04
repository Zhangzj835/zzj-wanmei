import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { defaultDewatermarkOutputPath } from './dewatermark'

describe('dewatermark paths', () => {
  it('appends _dewatermark suffix', () => {
    expect(defaultDewatermarkOutputPath('C:/media/clip.mp4')).toMatch(/clip_dewatermark\.mp4$/)
    expect(defaultDewatermarkOutputPath('C:/media/pic.png', 'D:/out')).toBe(
      join('D:/out', 'pic_dewatermark.png')
    )
  })
})
