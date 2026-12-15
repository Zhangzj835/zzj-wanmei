import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  MemorySecretCodec,
  clearProviderApiKey,
  getProviderApiKey,
  getProviderKeyHint,
  hasProviderApiKey,
  normalizeApiKeyInput,
  resetCredentialStoreForTests,
  setCredentialStorePaths,
  setProviderApiKey,
  setSecretCodec
} from './credential-store'

describe('credential-store', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'wanmei-cred-'))
    resetCredentialStoreForTests()
    setCredentialStorePaths(dir)
    setSecretCodec(new MemorySecretCodec())
  })

  afterEach(() => {
    resetCredentialStoreForTests()
    rmSync(dir, { recursive: true, force: true })
  })

  it('stores key encrypted and never exposes full key via hint', () => {
    setProviderApiKey('openai', 'sk-test-abcdef1234')
    expect(hasProviderApiKey('openai')).toBe(true)
    expect(getProviderApiKey('openai')).toBe('sk-test-abcdef1234')
    const hint = getProviderKeyHint('openai')
    expect(hint).toBe('****1234')
    expect(hint).not.toContain('sk-test')
  })

  it('clears key', () => {
    setProviderApiKey('deepseek', 'ds-key')
    clearProviderApiKey('deepseek')
    expect(hasProviderApiKey('deepseek')).toBe(false)
    expect(getProviderApiKey('deepseek')).toBeNull()
  })

  it('normalizes Bearer prefix, quotes and whitespace', () => {
    expect(normalizeApiKeyInput('  Bearer api-abc  ')).toBe('api-abc')
    expect(normalizeApiKeyInput('"api-xyz"')).toBe('api-xyz')
    expect(normalizeApiKeyInput('api-\nxyz')).toBe('api-xyz')
    setProviderApiKey('kling', 'Bearer api-kling-key')
    expect(getProviderApiKey('kling')).toBe('api-kling-key')
  })
})
