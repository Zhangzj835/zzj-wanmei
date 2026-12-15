import { readFileSync, statSync } from 'fs'
import { extname } from 'path'
import type { AiVideoGenerateRequest, AiVideoModelParams } from '../../../../shared/types'
import { clampVideoDurationSec } from '../../../../shared/ai-video-params'
import { authHeaders, fetchJson } from '../http'
import type { AiCatalogModel, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

/** 新标准路径中的 model slug（/text-to-video/{slug}） */
type KlingApiSlug =
  | 'kling-2.6'
  | 'kling-2.5-turbo'
  | 'kling-2.1'
  | 'kling-2.1-master'
  | 'kling-1.6'
  | 'kling-3.0'
  | 'kling-3.0-turbo'
  | 'kling-4.0'
  | 'kling-4.0-flash'

function klingParams(opts: {
  min: number
  max: number
  defaultSec?: number
  resolutions?: string[]
  aspectRatios?: string[]
}): AiVideoModelParams {
  return {
    durationSec: {
      min: opts.min,
      max: opts.max,
      default: opts.defaultSec ?? 5
    },
    aspectRatios: opts.aspectRatios ?? ['16:9', '9:16', '1:1'],
    resolutions: opts.resolutions ?? ['720p', '1080p'],
    refs: { firstFrame: true },
    inputModes: ['text', 'first_frame']
  }
}

/**
 * 可灵新标准视频模型。
 * catalog id 仍用旧式 kling-v*，请求时映射为路径 slug（kling-2.6 等）。
 */
const KLING_VIDEO_MODELS: AiCatalogModel[] = [
  {
    id: 'kling-v2-6',
    label: '可灵 V2.6',
    params: klingParams({ min: 5, max: 10 })
  },
  {
    id: 'kling-v2-5-turbo',
    label: '可灵 V2.5 Turbo',
    params: klingParams({ min: 5, max: 10 })
  },
  {
    id: 'kling-v2-1',
    label: '可灵 V2.1',
    params: klingParams({ min: 5, max: 10 })
  },
  {
    id: 'kling-v2-1-master',
    label: '可灵 V2.1 Master',
    params: klingParams({ min: 5, max: 10 })
  },
  {
    id: 'kling-v1-6',
    label: '可灵 V1.6',
    params: klingParams({ min: 5, max: 10 })
  },
  {
    id: 'kling-v3',
    label: '可灵 V3',
    params: klingParams({
      min: 3,
      max: 15,
      resolutions: ['720p', '1080p', '4k'],
      aspectRatios: ['21:9', '16:9', '9:16', '1:1', '4:3', '3:4']
    })
  },
  {
    id: 'kling-v3-turbo',
    label: '可灵 V3 Turbo',
    params: klingParams({
      min: 3,
      max: 15,
      resolutions: ['720p', '1080p'],
      aspectRatios: ['21:9', '16:9', '9:16', '1:1', '4:3', '3:4']
    })
  },
  {
    id: 'kling-v4',
    label: '可灵 V4.0',
    params: klingParams({
      min: 3,
      max: 15,
      resolutions: ['720p', '1080p', '4k'],
      aspectRatios: ['21:9', '16:9', '9:16', '1:1', '4:3', '3:4']
    })
  },
  {
    id: 'kling-v4-flash',
    label: '可灵 V4.0 Flash',
    params: klingParams({
      min: 3,
      max: 15,
      resolutions: ['720p', '1080p'],
      aspectRatios: ['21:9', '16:9', '9:16', '1:1', '4:3', '3:4']
    })
  }
]

const MODEL_TO_SLUG: Record<string, KlingApiSlug> = {
  'kling-v2-6': 'kling-2.6',
  'kling-2.6': 'kling-2.6',
  'kling-v2-5-turbo': 'kling-2.5-turbo',
  'kling-2.5-turbo': 'kling-2.5-turbo',
  'kling-v2-1': 'kling-2.1',
  'kling-2.1': 'kling-2.1',
  'kling-v2-1-master': 'kling-2.1-master',
  'kling-2.1-master': 'kling-2.1-master',
  'kling-v1-6': 'kling-1.6',
  'kling-1.6': 'kling-1.6',
  'kling-v3': 'kling-3.0',
  'kling-v3-0': 'kling-3.0',
  'kling-3.0': 'kling-3.0',
  'kling-v3-turbo': 'kling-3.0-turbo',
  'kling-3.0-turbo': 'kling-3.0-turbo',
  'kling-v4': 'kling-4.0',
  'kling-v4-0': 'kling-4.0',
  'kling-4.0': 'kling-4.0',
  'kling-v4-flash': 'kling-4.0-flash',
  'kling-4.0-flash': 'kling-4.0-flash'
}

interface KlingCreateResponse {
  code?: number
  message?: string
  data?: { id?: string; task_id?: string; status?: string }
}

interface KlingTaskItem {
  id?: string
  status?: string
  message?: string
  outputs?: Array<{ type?: string; url?: string }>
}

interface KlingTasksResponse {
  code?: number
  message?: string
  data?: KlingTaskItem | KlingTaskItem[]
}

/** 可灵视频生成（新标准：路径含型号 + Bearer API Key） */
export const klingProvider: AiProvider = {
  id: 'kling',
  label: '可灵',
  capabilities: ['video'],
  // 国内新系统域名；根路径无 /v1（新标准接口挂在根下）
  defaultBaseUrl: 'https://api-beijing.klingai.com',
  defaultModels: {
    video: 'kling-v2-6'
  },
  modelCatalog: {
    video: KLING_VIDEO_MODELS
  },

  async ping(ctx) {
    // 官方鉴权：Authorization = "Bearer <API Key>"（见 document-api/api/get-started/authentication）
    // 用免费账号接口探测，避免旧 /v1 + model_name（会按 JWT 解析）
    ensureKlingApiKeyShape(ctx.apiKey)
    const end = Date.now()
    const start = end - 7 * 24 * 60 * 60 * 1000
    const data = await fetchJson<{ code?: number; message?: string }>(
      `${trim(ctx.baseUrl)}/account/costs?start_time=${start}&end_time=${end}`,
      {
        headers: {
          ...klingAuthHeaders(ctx.apiKey, ctx.accessToken),
          'Content-Type': 'application/json'
        },
        signal: ctx.signal,
        timeoutMs: 15_000
      }
    ).catch((err) => {
      throw rewriteKlingAuthError(err, ctx.apiKey)
    })
    assertKlingOk(data, undefined, ctx.apiKey)
  },

  async generateVideo(req: AiVideoGenerateRequest, ctx: AiRequestContext): Promise<AiJobHandle> {
    const catalogId = normalizeKlingCatalogId(req.model)
    const catalog = KLING_VIDEO_MODELS.find((m) => m.id === catalogId)
    const params = catalog?.params as AiVideoModelParams | undefined
    const slug = toApiSlug(catalogId)
    const useImage =
      req.inputMode === 'first_frame' ||
      (!req.inputMode && Boolean(req.imagePath)) ||
      (req.inputMode !== 'text' && Boolean(req.imagePath))

    const duration = params
      ? clampVideoDurationSec(req.durationSec, params)
      : Math.min(10, Math.max(5, req.durationSec ?? 5))
    const resolution = pickResolution(req, params)

    const path = useImage ? `/image-to-video/${slug}` : `/text-to-video/${slug}`
    let body: Record<string, unknown>

    if (useImage) {
      if (!req.imagePath) throw new AiError('图生视频需要选择参考图', 'INVALID_INPUT')
      const contents: Array<Record<string, string>> = [
        { type: 'prompt', text: req.prompt },
        { type: 'first_frame', url: fileToDataUrl(req.imagePath) }
      ]
      body = {
        contents,
        settings: {
          duration,
          resolution
        }
      }
    } else {
      body = {
        prompt: req.prompt,
        settings: {
          duration,
          resolution,
          aspect_ratio: req.aspectRatio || '16:9'
        }
      }
    }

    ensureKlingApiKeyShape(ctx.apiKey)
    let data: KlingCreateResponse
    try {
      data = await fetchJson<KlingCreateResponse>(`${trim(ctx.baseUrl)}${path}`, {
        method: 'POST',
        headers: klingAuthHeaders(ctx.apiKey, ctx.accessToken),
        body,
        signal: ctx.signal
      })
    } catch (err) {
      throw rewriteKlingAuthError(mapModelError(err, slug), ctx.apiKey)
    }

    assertKlingOk(data, slug, ctx.apiKey)
    const taskId = data.data?.id || data.data?.task_id
    if (!taskId) {
      throw new AiError(data.message || '可灵任务创建失败', 'CREATE_FAILED')
    }
    return {
      remoteJobId: taskId,
      providerId: 'kling',
      status: 'queued',
      message: '可灵任务已提交'
    }
  },

  async pollVideo(remoteJobId, ctx): Promise<AiJobHandle> {
    let data: KlingTasksResponse
    try {
      data = await fetchJson<KlingTasksResponse>(
        `${trim(ctx.baseUrl)}/tasks?task_ids=${encodeURIComponent(remoteJobId)}`,
        {
          headers: klingAuthHeaders(ctx.apiKey, ctx.accessToken),
          signal: ctx.signal
        }
      )
    } catch (err) {
      throw rewriteKlingAuthError(err, ctx.apiKey)
    }
    assertKlingOk(data, undefined, ctx.apiKey)

    const items = Array.isArray(data.data) ? data.data : data.data ? [data.data] : []
    const task = items.find((t) => t.id === remoteJobId) || items[0]
    const st = (task?.status || '').toLowerCase()

    if (st === 'succeed' || st === 'succeeded' || st === 'success') {
      const url =
        task?.outputs?.find((o) => o.type === 'video' && o.url)?.url ||
        task?.outputs?.find((o) => o.url)?.url
      if (!url) throw new AiError('可灵成功但无视频地址', 'EMPTY_RESPONSE')
      return {
        remoteJobId,
        providerId: 'kling',
        status: 'succeeded',
        resultUrl: url,
        percent: 100
      }
    }
    if (st === 'failed' || st === 'fail') {
      return {
        remoteJobId,
        providerId: 'kling',
        status: 'failed',
        error: task?.message || data.message || '可灵任务失败'
      }
    }
    return {
      remoteJobId,
      providerId: 'kling',
      status: 'running',
      percent: st === 'processing' ? 55 : 35,
      message: `可灵状态：${st || 'processing'}`
    }
  }
}

function normalizeKlingCatalogId(model: string): string {
  const id = model.trim()
  if (!id || id === 'kling-v1') return 'kling-v2-6'
  if (MODEL_TO_SLUG[id] && KLING_VIDEO_MODELS.some((m) => m.id === id)) return id
  // 已是 slug 时反查 catalog
  const fromSlug = Object.entries(MODEL_TO_SLUG).find(
    ([catalogId, slug]) => slug === id && KLING_VIDEO_MODELS.some((m) => m.id === catalogId)
  )
  if (fromSlug) return fromSlug[0]
  return id
}

function toApiSlug(catalogOrSlug: string): KlingApiSlug {
  const mapped = MODEL_TO_SLUG[catalogOrSlug.trim()]
  if (mapped) return mapped
  // 容错：已是新 slug
  if (/^kling-[\d.]+/.test(catalogOrSlug)) return catalogOrSlug as KlingApiSlug
  return 'kling-2.6'
}

function pickResolution(
  req: AiVideoGenerateRequest,
  params?: AiVideoModelParams
): string {
  const allowed = params?.resolutions
  if (req.resolution && (!allowed || allowed.includes(req.resolution))) {
    return req.resolution
  }
  // 兼容旧 UI：std/pro → 720p/1080p
  if (req.mode === 'pro') return allowed?.includes('1080p') ? '1080p' : allowed?.[0] || '1080p'
  if (req.mode === 'std') return allowed?.includes('720p') ? '720p' : allowed?.[0] || '720p'
  return allowed?.[0] || '720p'
}

function klingAuthHeaders(apiKey: string, accessToken?: string | null): Record<string, string> {
  // 账号代理走 accessToken；直连必须用控制台 API Key（官方：Bearer + 空格 + Key）
  return authHeaders(apiKey, accessToken)
}

function ensureKlingApiKeyShape(apiKey: string): void {
  const key = apiKey.replace(/^Bearer\s+/i, '').trim()
  if (!key) {
    throw new AiError('可灵 API Key 为空，请在设置中重新粘贴并保存', 'NO_API_KEY')
  }
  // 用户误填 AK:SK / AK|SK
  if (/[:|]/.test(key) && !key.startsWith('api-')) {
    throw new AiError(
      '可灵新标准接口只需一把 API Key（控制台复制，通常以 api- 开头）。请勿填写 AccessKey/SecretKey 组合。',
      'INVALID_INPUT'
    )
  }
}

function assertKlingOk(
  data: { code?: number; message?: string },
  slug?: string,
  apiKey?: string
): void {
  if (data.code == null || data.code === 0) return
  const msg = data.message || `可灵业务错误 code=${data.code}`
  if (/model not exist/i.test(msg) && slug) {
    throw new AiError(
      `可灵模型不可用（${slug}）。请换用 V2.6 / V3 / V4 等当前模型，或确认账号已开通该模型。`,
      'CREATE_FAILED'
    )
  }
  if (data.code >= 1000 && data.code <= 1004) {
    throw rewriteKlingAuthError(new AiError(msg, 'HTTP_ERROR', 401), apiKey)
  }
  throw new AiError(msg, 'HTTP_ERROR')
}

function mapModelError(err: unknown, slug: string): unknown {
  const raw = err instanceof Error ? err.message : String(err)
  if (/model not exist/i.test(raw)) {
    return new AiError(
      `可灵模型不可用（${slug}）。请换用 V2.6 / V3 / V4 等当前模型，或确认账号已开通该模型。`,
      'CREATE_FAILED',
      err instanceof AiError ? err.status : undefined
    )
  }
  return err
}

function rewriteKlingAuthError(err: unknown, apiKey?: string): Error {
  if (!(err instanceof Error)) return new AiError(String(err), 'PROVIDER')
  const vendor = err.message
  const looksAuth =
    /token was expected to have 3 parts|Auth failed|does not support AK\/SK|Authorization|身份验证|100[0-4]/i.test(
      vendor
    )
  if (!looksAuth) {
    return err instanceof AiError ? err : new AiError(vendor, 'PROVIDER')
  }
  const prefix = apiKey?.replace(/^Bearer\s+/i, '').trim().slice(0, 4) || ''
  const hint =
    prefix && !prefix.toLowerCase().startsWith('api')
      ? '当前 Key 看起来不像控制台「API Key」（通常以 api- 开头），请勿使用旧版 AccessKey。'
      : '请到 https://klingai.com/dev/api-key 新建 API Key，保存后再测；若开了 IP 白名单请加入本机公网 IP。'
  return new AiError(
    `可灵鉴权失败（${vendor}）。${hint}`,
    'HTTP_ERROR',
    err instanceof AiError ? err.status : 401
  )
}

function fileToDataUrl(filePath: string): string {
  const size = statSync(filePath).size
  const maxBytes = 50 * 1024 * 1024
  if (size > maxBytes) {
    throw new AiError(
      `参考图过大（${Math.round(size / 1024 / 1024)}MB），请压缩到 50MB 以内`,
      'INVALID_INPUT'
    )
  }
  const buf = readFileSync(filePath)
  const ext = extname(filePath).replace('.', '').toLowerCase() || 'png'
  const mime =
    ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
        ? 'image/webp'
        : 'image/png'
  return `data:${mime};base64,${buf.toString('base64')}`
}

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}
