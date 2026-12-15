import { env } from '../env.js'
import { HttpError } from '../lib/errors.js'

export type UpstreamProvider =
  | 'openai'
  | 'deepseek'
  | 'dashscope'
  | 'siliconflow'
  | 'kling'
  | 'volcengine'

const BASE: Record<UpstreamProvider, string> = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
  dashscope: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  siliconflow: 'https://api.siliconflow.cn/v1',
  kling: 'https://api-beijing.klingai.com',
  volcengine: 'https://ark.cn-beijing.volces.com/api/v3'
}

export function resolveUpstreamKey(provider: string): { baseUrl: string; apiKey: string } {
  const p = provider as UpstreamProvider
  const baseUrl = BASE[p]
  if (!baseUrl) throw new HttpError(400, `未知上游厂商：${provider}`)

  let apiKey = ''
  switch (p) {
    case 'openai':
      apiKey = env.openaiApiKey
      break
    case 'deepseek':
      apiKey = env.deepseekApiKey
      break
    case 'dashscope':
      apiKey = env.dashscopeApiKey
      break
    case 'siliconflow':
      apiKey = env.siliconflowApiKey
      break
    case 'volcengine':
      apiKey = env.volcengineApiKey
      break
    case 'kling':
      apiKey = env.klingApiKey
      break
  }
  if (!apiKey) {
    throw new HttpError(503, `服务端未配置 ${provider} 上游 Key`, 'UPSTREAM_KEY_MISSING')
  }
  return { baseUrl, apiKey }
}

function extractUpstreamMessage(json: unknown, text: string, status: number): string {
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>
    if (obj.error && typeof obj.error === 'object') {
      const em = (obj.error as { message?: unknown }).message
      if (typeof em === 'string' && em) return em
    }
    if (typeof obj.error === 'string' && obj.error) return obj.error
    if (typeof obj.message === 'string' && obj.message) return obj.message
  }
  if (text.trim()) return text.slice(0, 300)
  return `上游 HTTP ${status}`
}

export async function upstreamFetch(
  provider: string,
  path: string,
  init: {
    method?: string
    body?: unknown
    headers?: Record<string, string>
    rawBody?: BodyInit
    expectBinary?: boolean
  } = {}
): Promise<{ status: number; json?: unknown; bytes?: Buffer; contentType?: string }> {
  const { baseUrl, apiKey } = resolveUpstreamKey(provider)
  const url = `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    ...(init.headers || {})
  }
  let body: BodyInit | undefined
  if (init.rawBody !== undefined) {
    body = init.rawBody
  } else if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(init.body)
  }
  const res = await fetch(url, { method: init.method || 'GET', headers, body })
  const ct = res.headers.get('content-type') || ''
  if (init.expectBinary || ct.includes('audio/') || ct.includes('octet-stream')) {
    const ab = await res.arrayBuffer()
    if (!res.ok) {
      const text = Buffer.from(ab).toString('utf8')
      throw new HttpError(502, `上游错误 HTTP ${res.status}: ${text.slice(0, 300)}`)
    }
    return { status: res.status, bytes: Buffer.from(ab), contentType: ct }
  }
  const text = await res.text()
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }
  if (!res.ok) {
    throw new HttpError(502, extractUpstreamMessage(json, text, res.status))
  }
  return { status: res.status, json }
}
