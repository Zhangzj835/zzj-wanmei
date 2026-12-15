import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { AiProviderId } from '../../../shared/types'

export interface SecretCodec {
  isAvailable(): boolean
  encryptString(plain: string): string
  decryptString(payload: string): string
}

/** Electron safeStorage；单测可注入 MemorySecretCodec */
let codec: SecretCodec | null = null
let userDataPath: string | null = null

export function setCredentialStorePaths(dir: string): void {
  userDataPath = dir
}

export function setSecretCodec(next: SecretCodec): void {
  codec = next
}

export function resetCredentialStoreForTests(): void {
  codec = null
  userDataPath = null
}

function resolveUserData(): string {
  if (userDataPath) return userDataPath
  // 延迟加载 electron，便于 vitest 不启动 Electron
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { app } = require('electron') as typeof import('electron')
  return app.getPath('userData')
}

function getCodec(): SecretCodec {
  if (codec) return codec
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { safeStorage } = require('electron') as typeof import('electron')
  codec = {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encryptString: (plain) => safeStorage.encryptString(plain).toString('base64'),
    decryptString: (payload) => safeStorage.decryptString(Buffer.from(payload, 'base64'))
  }
  return codec
}

interface StoredFile {
  version: 1
  keys: Partial<Record<AiProviderId, string>>
}

function storePath(): string {
  return join(resolveUserData(), 'wanmei-ai-credentials.json')
}

function readFile(): StoredFile {
  try {
    const path = storePath()
    if (!existsSync(path)) return { version: 1, keys: {} }
    const raw = JSON.parse(readFileSync(path, 'utf8')) as StoredFile
    if (!raw || raw.version !== 1 || typeof raw.keys !== 'object') {
      return { version: 1, keys: {} }
    }
    return raw
  } catch {
    return { version: 1, keys: {} }
  }
}

function writeFile(data: StoredFile): void {
  const dir = resolveUserData()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(storePath(), JSON.stringify(data, null, 2), 'utf8')
}

/** 规范化粘贴的 Key：去空白/引号，并去掉误粘贴的 Bearer 前缀 */
export function normalizeApiKeyInput(apiKey: string): string {
  let key = apiKey.replace(/^\uFEFF/, '').trim()
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim()
  }
  key = key.replace(/^Bearer\s+/i, '').trim()
  // 去掉复制时可能带入的换行/空白
  key = key.replace(/\s+/g, '')
  return key
}

export function setProviderApiKey(providerId: AiProviderId, apiKey: string): void {
  const trimmed = normalizeApiKeyInput(apiKey)
  if (!trimmed) {
    clearProviderApiKey(providerId)
    return
  }
  const c = getCodec()
  const file = readFile()
  if (c.isAvailable()) {
    file.keys[providerId] = c.encryptString(trimmed)
  } else {
    // 无加密能力时仍本地保存（开发机兜底）；不以明文暴露给渲染进程
    file.keys[providerId] = `plain:${Buffer.from(trimmed, 'utf8').toString('base64')}`
  }
  writeFile(file)
}

export function clearProviderApiKey(providerId: AiProviderId): void {
  const file = readFile()
  delete file.keys[providerId]
  writeFile(file)
}

export function getProviderApiKey(providerId: AiProviderId): string | null {
  const enc = readFile().keys[providerId]
  if (!enc) return null
  try {
    const raw = enc.startsWith('plain:')
      ? Buffer.from(enc.slice(6), 'base64').toString('utf8')
      : getCodec().decryptString(enc)
    const key = normalizeApiKeyInput(raw)
    return key || null
  } catch {
    return null
  }
}

export function hasProviderApiKey(providerId: AiProviderId): boolean {
  return Boolean(readFile().keys[providerId])
}

export function listConfiguredProviderIds(): AiProviderId[] {
  return Object.keys(readFile().keys) as AiProviderId[]
}

/** 仅用于 UI：末 4 位提示 */
export function getProviderKeyHint(providerId: AiProviderId): string | undefined {
  const key = getProviderApiKey(providerId)
  if (!key) return undefined
  if (key.length <= 4) return '****'
  return `****${key.slice(-4)}`
}

export class MemorySecretCodec implements SecretCodec {
  isAvailable(): boolean {
    return true
  }
  encryptString(plain: string): string {
    return Buffer.from(plain, 'utf8').toString('base64')
  }
  decryptString(payload: string): string {
    return Buffer.from(payload, 'base64').toString('utf8')
  }
}
