import { describe, expect, it } from 'vitest'
import { toHistoryPayload } from './history-payload'

describe('toHistoryPayload', () => {
  it('clones plain objects', () => {
    expect(toHistoryPayload({ prompt: 'hi', n: 1 })).toEqual({ prompt: 'hi', n: 1 })
  })

  it('returns undefined for nullish', () => {
    expect(toHistoryPayload(null)).toBeUndefined()
    expect(toHistoryPayload(undefined)).toBeUndefined()
  })

  it('truncates very long strings', () => {
    const long = 'x'.repeat(90_000)
    const payload = toHistoryPayload({ markdown: long })
    expect(typeof payload?.markdown).toBe('string')
    expect(String(payload?.markdown).endsWith('…(已截断)')).toBe(true)
    expect(String(payload?.markdown).length).toBeLessThan(long.length)
  })
})
