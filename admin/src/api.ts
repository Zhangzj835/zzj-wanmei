const TOKEN_KEY = 'wanmei_admin_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.headers as Record<string, string>)
  }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body = init.body
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(init.json)
  }
  const res = await fetch(path, { ...init, headers, body })
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { message: text }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message: string }).message)
        : `HTTP ${res.status}`
    throw new Error(msg)
  }
  return data as T
}

export type UserRow = {
  userId: string
  username: string
  displayName: string
  avatarUrl: string | null
  balance: number
  role: string
  status: string
}

export type ModelRow = {
  id: string
  modelId: string
  label: string
  capability: string
  upstreamProvider: string
  upstreamModel: string
  unitPrice: number
  unitType: string
  enabled: boolean
  sortOrder: number
}
