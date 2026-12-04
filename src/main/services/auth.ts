import type { AppConfig, AuthSession } from '../../shared/types'

const config: AppConfig = {
  // 后续联网登录时填写真实 API 地址
  apiBaseUrl: ''
}

let session: AuthSession = {
  authenticated: false,
  userId: null,
  displayName: '访客',
  mode: 'guest',
  accessToken: null
}

export function getConfig(): AppConfig {
  return { ...config }
}

export function setApiBaseUrl(url: string): AppConfig {
  config.apiBaseUrl = url.trim()
  return getConfig()
}

export function getSession(): AuthSession {
  return { ...session }
}

/**
 * 对接自建后端：POST {apiBaseUrl}/v1/auth/login
 * 后端未就绪或未配置时抛出可读错误；自备 Key 路径不受影响。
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
  const text = await res.text()
  let data: Record<string, unknown> = {}
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    data = { message: text }
  }
  if (!res.ok) {
    const msg =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      `登录失败（HTTP ${res.status}）`
    throw new Error(msg)
  }
  const token =
    (typeof data.accessToken === 'string' && data.accessToken) ||
    (typeof data.token === 'string' && data.token) ||
    null
  if (!token) {
    throw new Error('登录响应缺少 accessToken')
  }
  session = {
    authenticated: true,
    userId: typeof data.userId === 'string' ? data.userId : username,
    displayName:
      typeof data.displayName === 'string' ? data.displayName : username || '在线用户',
    mode: 'online',
    accessToken: token
  }
  return getSession()
}

export async function logout(): Promise<AuthSession> {
  session = {
    authenticated: false,
    userId: null,
    displayName: '访客',
    mode: 'guest',
    accessToken: null
  }
  return getSession()
}

/** 测试用：直接注入在线会话 */
export function setSessionForTests(next: AuthSession): void {
  session = { ...next }
}

function joinAuth(apiBaseUrl: string, path: string): string {
  const trimmed = apiBaseUrl.replace(/\/+$/, '')
  if (/\/v1$/i.test(trimmed) && path.startsWith('/v1/')) {
    return `${trimmed}${path.slice(3)}`
  }
  return `${trimmed}${path}`
}
