import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type { AccountProfile, AppConfig, AuthSession } from '../../shared/types'

const config: AppConfig = {
  apiBaseUrl: ''
}

let session: AuthSession = guestSession()

function guestSession(): AuthSession {
  return {
    authenticated: false,
    userId: null,
    displayName: '访客',
    mode: 'guest',
    accessToken: null,
    avatarUrl: null,
    balance: null
  }
}

function sessionPath(): string {
  return join(app.getPath('userData'), 'wanmei-auth-session.json')
}

function configPath(): string {
  return join(app.getPath('userData'), 'wanmei-app-config.json')
}

export function loadPersistedAuth(): void {
  try {
    if (existsSync(configPath())) {
      const raw = JSON.parse(readFileSync(configPath(), 'utf8')) as AppConfig
      if (typeof raw.apiBaseUrl === 'string') config.apiBaseUrl = raw.apiBaseUrl
    }
  } catch {
    /* ignore */
  }
  try {
    if (!existsSync(sessionPath())) return
    const raw = JSON.parse(readFileSync(sessionPath(), 'utf8')) as AuthSession
    if (raw?.authenticated && raw.accessToken && raw.mode === 'online') {
      session = {
        authenticated: true,
        userId: raw.userId || null,
        displayName: raw.displayName || '在线用户',
        mode: 'online',
        accessToken: raw.accessToken,
        avatarUrl: raw.avatarUrl ?? null,
        balance: typeof raw.balance === 'number' ? raw.balance : null
      }
    }
  } catch {
    /* ignore */
  }
}

function persistConfig(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(configPath(), JSON.stringify(config, null, 2), 'utf8')
  } catch {
    /* ignore */
  }
}

function persistSession(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    if (!session.authenticated) {
      if (existsSync(sessionPath())) writeFileSync(sessionPath(), '{}', 'utf8')
      return
    }
    writeFileSync(sessionPath(), JSON.stringify(session, null, 2), 'utf8')
  } catch {
    /* ignore */
  }
}

export function getConfig(): AppConfig {
  return { ...config }
}

export function setApiBaseUrl(url: string): AppConfig {
  config.apiBaseUrl = url.trim()
  persistConfig()
  return getConfig()
}

export function getSession(): AuthSession {
  return { ...session }
}

function applyLoginPayload(data: Record<string, unknown>, fallbackUser: string): AuthSession {
  const token =
    (typeof data.accessToken === 'string' && data.accessToken) ||
    (typeof data.token === 'string' && data.token) ||
    null
  if (!token) throw new Error('登录响应缺少 accessToken')
  session = {
    authenticated: true,
    userId: typeof data.userId === 'string' ? data.userId : fallbackUser,
    displayName:
      typeof data.displayName === 'string' ? data.displayName : fallbackUser || '在线用户',
    mode: 'online',
    accessToken: token,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    balance: typeof data.balance === 'number' ? data.balance : null
  }
  persistSession()
  return getSession()
}

/**
 * 对接自建后端：POST {apiBaseUrl}/v1/auth/login
 */
export async function login(username: string, password: string): Promise<AuthSession> {
  const base = config.apiBaseUrl?.trim()
  if (!base) {
    throw new Error('请先在设置中填写 apiBaseUrl（自建后端地址）')
  }
  const url = joinAuth(base, '/v1/auth/login')
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username, password })
  })
  const data = await readJson(res)
  if (!res.ok) {
    throw new Error(errorMessage(data, `登录失败（HTTP ${res.status}）`))
  }
  return applyLoginPayload(data, username)
}

export async function logout(): Promise<AuthSession> {
  const base = config.apiBaseUrl?.trim()
  const token = session.accessToken
  if (base && token) {
    try {
      await fetch(joinAuth(base, '/v1/auth/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
      })
    } catch {
      /* ignore network */
    }
  }
  session = guestSession()
  persistSession()
  return getSession()
}

export async function getMe(): Promise<AccountProfile> {
  const data = await authedJson('GET', '/v1/me')
  const profile = toProfile(data)
  session = {
    ...session,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    balance: profile.balance
  }
  persistSession()
  return profile
}

export async function updateProfile(patch: { displayName?: string }): Promise<AccountProfile> {
  const data = await authedJson('PATCH', '/v1/me', patch)
  const profile = toProfile(data)
  session = {
    ...session,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    balance: profile.balance
  }
  persistSession()
  return profile
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await authedJson('POST', '/v1/me/password', { oldPassword, newPassword })
}

export async function uploadAvatar(filePath: string): Promise<AccountProfile> {
  const base = requireBase()
  const token = requireToken()
  const { readFileSync: read } = await import('fs')
  const { basename } = await import('path')
  const buf = read(filePath)
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(buf)]), basename(filePath))
  const res = await fetch(joinAuth(base, '/v1/me/avatar'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    body: form
  })
  const data = await readJson(res)
  if (!res.ok) throw new Error(errorMessage(data, `上传失败（HTTP ${res.status}）`))
  const profile = toProfile(data)
  session = {
    ...session,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    balance: profile.balance
  }
  persistSession()
  return profile
}

/** 测试用：直接注入在线会话 */
export function setSessionForTests(next: AuthSession): void {
  session = { ...next }
}

function requireBase(): string {
  const base = config.apiBaseUrl?.trim()
  if (!base) throw new Error('请先配置 apiBaseUrl')
  return base
}

function requireToken(): string {
  if (!session.accessToken || session.mode !== 'online') throw new Error('请先登录')
  return session.accessToken
}

async function authedJson(
  method: string,
  path: string,
  body?: unknown
): Promise<Record<string, unknown>> {
  const base = requireBase()
  const token = requireToken()
  const res = await fetch(joinAuth(base, path), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  const data = await readJson(res)
  if (!res.ok) throw new Error(errorMessage(data, `请求失败（HTTP ${res.status}）`))
  return data
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text()
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    return { message: text }
  }
}

function errorMessage(data: Record<string, unknown>, fallback: string): string {
  if (typeof data.message === 'string' && data.message) return data.message
  if (typeof data.error === 'string' && data.error) return data.error
  return fallback
}

function toProfile(data: Record<string, unknown>): AccountProfile {
  return {
    userId: String(data.userId || ''),
    username: String(data.username || ''),
    displayName: String(data.displayName || ''),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    balance: typeof data.balance === 'number' ? data.balance : 0,
    role: String(data.role || 'user'),
    status: String(data.status || 'active')
  }
}

function joinAuth(apiBaseUrl: string, path: string): string {
  const trimmed = apiBaseUrl.replace(/\/+$/, '')
  if (/\/v1$/i.test(trimmed) && path.startsWith('/v1/')) {
    return `${trimmed}${path.slice(3)}`
  }
  return `${trimmed}${path}`
}
