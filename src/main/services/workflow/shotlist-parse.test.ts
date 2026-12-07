import { describe, expect, it } from 'vitest'
import { parseShotlistMarkdown } from './shotlist-parse'

describe('parseShotlistMarkdown', () => {
  it('parses markdown table', () => {
    const md = `
| 镜号 | 画面 | 台词 | 时长 |
|------|------|------|------|
| 1 | 特写咖啡机 | 早起第一杯 | 5 |
| 2 | 手冲特写 | 香气扑鼻 | 4 |
`
    const shots = parseShotlistMarkdown(md)
    expect(shots).toHaveLength(2)
    expect(shots[0].visual).toContain('咖啡机')
    expect(shots[0].voiceover).toContain('早起')
    expect(shots[1].index).toBe(2)
  })

  it('parses heading blocks', () => {
    const md = `
## 镜头 1 开场
画面：城市晨光
台词：新的一天

## 镜头 2 产品
画面：产品特写
口播：轻巧便携
`
    const shots = parseShotlistMarkdown(md)
    expect(shots.length).toBeGreaterThanOrEqual(2)
    expect(shots[0].visual).toContain('晨光')
    expect(shots[1].voiceover || '').toMatch(/轻巧|便携/)
  })

  it('parses numbered list', () => {
    const md = `
1. 画面：远景山峦；台词：出走半生
2. 画面：近景笑脸
`
    const shots = parseShotlistMarkdown(md)
    expect(shots).toHaveLength(2)
    expect(shots[0].visual).toContain('山峦')
  })

  it('fallback single shot', () => {
    const shots = parseShotlistMarkdown('整段口播没有结构')
    expect(shots).toHaveLength(1)
    expect(shots[0].visual).toContain('整段口播')
  })
})
