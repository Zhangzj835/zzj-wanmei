import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../user-settings', () => ({
  getUserSettings: () => ({
    defaultOutputDir: '',
    preferGpu: true,
    aiCredentialMode: 'preferAccount',
    aiDefaultModels: {}
  })
}))

vi.mock('../auth', () => ({
  getSession: () => ({
    authenticated: true,
    userId: 'u1',
    displayName: '在线',
    mode: 'online',
    accessToken: 'bearer-tok'
  }),
  getConfig: () => ({ apiBaseUrl: 'http://127.0.0.1:3999' })
}))

import {
  MemorySecretCodec,
  resetCredentialStoreForTests,
  setCredentialStorePaths,
  setSecretCodec
} from './credential-store'
import { resolveRoute } from './ai-router'

describe('account proxy routing', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'wanmei-proxy-'))
    resetCredentialStoreForTests()
    setCredentialStorePaths(dir)
    setSecretCodec(new MemorySecretCodec())
  })

  afterEach(() => {
    resetCredentialStoreForTests()
    rmSync(dir, { recursive: true, force: true })
  })

  it('routes to apiBaseUrl/v1 with Bearer token', () => {
    const route = resolveRoute('openai', 'chat')
    expect(route.via).toBe('account')
    expect(route.provider.id).toBe('wanmei')
    expect(route.ctx.baseUrl).toBe('http://127.0.0.1:3999/v1')
    expect(route.ctx.accessToken).toBe('bearer-tok')
  })
})
