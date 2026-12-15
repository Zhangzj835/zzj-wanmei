import { describe, expect, it } from 'vitest'
import { interpolateTemplate } from './interpolate'
import { portsCompatible } from '../../../shared/workflow-catalog'

describe('interpolateTemplate', () => {
  it('replaces shot and topic fields', () => {
    const out = interpolateTemplate('{{topic}} — {{shot.visual}} #{{shot.index}}', {
      topic: '咖啡机',
      shot: { index: 2, visual: '特写金属机身' }
    })
    expect(out).toBe('咖啡机 — 特写金属机身 #2')
  })

  it('leaves unknown empty', () => {
    expect(interpolateTemplate('x={{missing}}', {})).toBe('x=')
  })
})

describe('portsCompatible', () => {
  it('allows imagePath to imagePaths', () => {
    expect(portsCompatible('imagePath', 'imagePaths')).toBe(true)
    expect(portsCompatible('videoPath', 'videoPaths')).toBe(true)
    expect(portsCompatible('text', 'markdown')).toBe(true)
    expect(portsCompatible('shotlist', 'imagePath')).toBe(false)
  })
})
