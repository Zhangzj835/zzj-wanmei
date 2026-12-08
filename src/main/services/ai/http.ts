import { AiError } from './types'

export interface FetchJsonOptions {
  method?: string
  headers?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
}

export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { method = 'GET', headers = {}, body, signal, timeoutMs = 120_000 } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = (): void => controller.abort()
  signal?.addEventListener('abort', onAbort)

  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })
    const text = await res.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = { raw: text }
      }
    }
    if (!res.ok) {
      throw new AiError(summarizeHttpError(res.status, data, url), 'HTTP_ERROR', res.status)
    }
    return data as T
  } catch (err) {
    if (err instanceof AiError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiError('请求已取消或超时', 'ABORTED')
    }
    throw new AiError(err instanceof Error ? err.message : String(err), 'NETWORK')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function fetchBinary(
  url: string,
  options: Omit<FetchJsonOptions, 'body'> & { body?: unknown } = {}
): Promise<Buffer> {
  const { method = 'GET', headers = {}, body, signal, timeoutMs = 180_000 } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = (): void => controller.abort()
  signal?.addEventListener('abort', onAbort)

  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })
    if (!res.ok) {
      const text = await res.text()
      let data: unknown = text
      try {
        data = JSON.parse(text)
      } catch {
        /* keep text */
      }
      throw new AiError(summarizeHttpError(res.status, data, url), 'HTTP_ERROR', res.status)
    }
    const ab = await res.arrayBuffer()
    return Buffer.from(ab)
  } catch (err) {
    if (err instanceof AiError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiError('请求已取消或超时', 'ABORTED')
    }
    throw new AiError(err instanceof Error ? err.message : String(err), 'NETWORK')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export function summarizeHttpError(status: number, data: unknown, url?: string): string {
  const msg = extractErrorMessage(data)
  const pathHint = url ? ` · ${shortUrl(url)}` : ''
  if (status === 401) return msg || 'API Key 无效或未授权（401）'
  if (status === 402) return msg || '账号余额不足，请充值后重试'
  if (status === 403) return msg || '无权限或账号已停用'
  if (status === 404) {
    return (
      msg ||
      `接口不存在（HTTP 404）${pathHint}。请确认模型与音色匹配，并重启应用以加载最新接口`
    )
  }
  if (status === 429) return msg || '请求过于频繁，请稍后重试（429）'
  if (status >= 500) return msg || `厂商服务异常（${status}）`
  return msg || `请求失败（HTTP ${status}）${pathHint}`
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname}`
  } catch {
    return url.slice(0, 120)
  }
}

function extractErrorMessage(data: unknown): string {
  if (!data || typeof data !== 'object') {
    return typeof data === 'string' ? data.slice(0, 300) : ''
  }
  const obj = data as Record<string, unknown>
  if (typeof obj.error === 'string') return obj.error
  if (obj.error && typeof obj.error === 'object') {
    const e = obj.error as Record<string, unknown>
    if (typeof e.message === 'string') return e.message
  }
  if (typeof obj.message === 'string') return obj.message
  if (typeof obj.msg === 'string') return obj.msg
  if (typeof obj.raw === 'string') return obj.raw.slice(0, 300)
  return ''
}

export function authHeaders(apiKey: string, accessToken?: string | null): Record<string, string> {
  if (accessToken) {
    return { Authorization: `Bearer ${accessToken}` }
  }
  // 与可灵等官方文档一致：Authorization = "Bearer XXX"（Bearer 与 Key 之间一个空格）
  const key = apiKey.replace(/^Bearer\s+/i, '').trim()
  return { Authorization: `Bearer ${key}` }
}
