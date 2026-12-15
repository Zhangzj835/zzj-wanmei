import { describe, expect, it } from 'vitest'
import { makeTimesteps, sigmaAt } from './local-image-scheduler'

describe('local-image-scheduler', () => {
  it('makeTimesteps uses high-to-low linspace ending near 0', () => {
    expect(makeTimesteps(1)).toEqual([999])
    expect(makeTimesteps(2)).toEqual([999, 0])
    expect(makeTimesteps(4)).toEqual([999, 666, 333, 0])
    const t20 = makeTimesteps(20)
    expect(t20[0]).toBe(999)
    expect(t20[t20.length - 1]).toBe(0)
    expect(t20.length).toBe(20)
  })

  it('sigmaAt is larger at high noise timesteps', () => {
    expect(sigmaAt(999)).toBeGreaterThan(sigmaAt(500))
    expect(sigmaAt(500)).toBeGreaterThan(sigmaAt(0))
  })
})
