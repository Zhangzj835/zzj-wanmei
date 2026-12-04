import type { AppConfig, AuthSession } from '../../shared/types'

const config: AppConfig = {
  // 后续联网登录时填写真实 API 地址
  apiBaseUrl: ''
}

let session: AuthSession = {
  authenticated: false,
  userId: null,
  displayName: '访客',
  mode: 'guest'
}

export function getConfig(): AppConfig {
  return { ...config }
}

export function setApiBaseUrl(url: string): AppConfig {
  config.apiBaseUrl = url
  return getConfig()
}

export function getSession(): AuthSession {
  return { ...session }
}

/** 第一版仅本地 guest；后续在此对接 HTTP 登录 */
export async function login(_username: string, _password: string): Promise<AuthSession> {
  throw new Error('联网登录将在后续版本开放')
}

export async function logout(): Promise<AuthSession> {
  session = {
    authenticated: false,
    userId: null,
    displayName: '访客',
    mode: 'guest'
  }
  return getSession()
}
