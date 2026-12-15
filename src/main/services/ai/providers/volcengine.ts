import { readFileSync, statSync } from 'fs'
import { extname } from 'path'
import type {
  AiChatRequest,
  AiChatResult,
  AiImageGenerateRequest,
  AiImageModelParams,
  AiVideoGenerateRequest,
  AiVideoInputMode,
  AiVideoModelParams,
  AiVideoOmniTaskType
} from '../../../../shared/types'
import { resolveReferenceImagePaths } from '../../../../shared/ai-image-params'
import { clampVideoDurationSec } from '../../../../shared/ai-video-params'
import { authHeaders, fetchBinary, fetchJson } from '../http'
import type { AiBinaryResult, AiCatalogModel, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

const SEEDANCE_RATIOS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive'] as const

const SEEDANCE_OMNI: AiVideoOmniTaskType[] = [
  'auto',
  'reference',
  'edit',
  'extend'
]

const SEEDANCE_INPUT_MODES: AiVideoInputMode[] = [
  'text',
  'first_frame',
  'first_last_frame',
  'omni'
]

function seedanceParams(opts: {
  maxDuration: number
  resolutions: string[]
  omni?: boolean
}): AiVideoModelParams {
  const omni = opts.omni !== false
  return {
    durationSec: {
      min: 4,
      max: opts.maxDuration,
      default: 5,
      allowAuto: omni
    },
    aspectRatios: [...SEEDANCE_RATIOS],
    ...(opts.resolutions.length ? { resolutions: opts.resolutions } : {}),
    refs: {
      firstFrame: true,
      lastFrame: omni,
      referenceImage: omni,
      referenceVideo: omni,
      referenceAudio: omni,
      maxReferenceImages: 4
    },
    omniTaskTypes: omni ? [...SEEDANCE_OMNI] : undefined,
    inputModes: omni ? [...SEEDANCE_INPUT_MODES] : ['text', 'first_frame']
  }
}

const CHAT_MODELS = [
  { id: 'doubao-seed-1-6-251015', label: '豆包 Seed 1.6' },
  { id: 'doubao-seed-1-6-lite-251015', label: '豆包 Seed 1.6 Lite' },
  { id: 'doubao-1-5-pro-32k-250115', label: '豆包 1.5 Pro 32K' },
  { id: 'doubao-seed-2-1-pro-260915', label: '豆包 Seed 2.1 Pro' }
] as const

const SEEDREAM_55_SIZES = [
  { id: '1K', label: '1K（档位）' },
  { id: '1.5K', label: '1.5K（档位）' },
  { id: '2K', label: '2K（档位，推荐）' },
  { id: '2048x2048', label: '2048×2048（1:1）' },
  { id: '2560x1440', label: '2560×1440（16:9）' },
  { id: '1440x2560', label: '1440×2560（9:16）' },
  { id: '2880x1440', label: '2880×1440（2:1）' },
  { id: '2304x1728', label: '2304×1728（4:3）' },
  { id: '1728x2304', label: '1728×2304（3:4）' }
]

const SEEDREAM_40_SIZES = [
  { id: '1K', label: '1K（档位）' },
  { id: '2K', label: '2K（档位，推荐）' },
  { id: '4K', label: '4K（档位）' },
  { id: '2048x2048', label: '2048×2048（1:1）' },
  { id: '2560x1440', label: '2560×1440（16:9）' },
  { id: '1440x2560', label: '1440×2560（9:16）' },
  { id: '3840x2160', label: '3840×2160（16:9 4K）' },
  { id: '2160x3840', label: '2160×3840（9:16 4K）' }
]

function seedreamImageParams(opts: {
  sizes: AiImageModelParams['sizes']
  defaultSize: string
  maxN: number
  maxReferenceImages: number
  transparentBackground?: boolean
}): AiImageModelParams {
  return {
    sizes: opts.sizes,
    defaultSize: opts.defaultSize,
    n: { min: 1, max: opts.maxN, default: 1 },
    negativePrompt: true,
    seed: true,
    maxReferenceImages: opts.maxReferenceImages,
    transparentBackground: opts.transparentBackground,
    sizeField: 'size'
  }
}

const IMAGE_MODELS: AiCatalogModel[] = [
  {
    id: 'doubao-seedream-5-5-261028',
    label: 'Seedream 5.5',
    description:
      '火山方舟最新文生图 / 图生图模型。支持多参考图融合与原生透明背景，分辨率档位为 1K / 1.5K / 2K；单次输出一张图。',
    features: [
      '文生图 / 单图生图 / 多参考图（最多 10 张）',
      '分辨率：1K、1.5K、2K 或自定义像素',
      '原生 RGBA 透明背景',
      '负面提示词、随机种子',
      '暂不支持组图（n=1）'
    ],
    params: seedreamImageParams({
      sizes: SEEDREAM_55_SIZES,
      defaultSize: '2K',
      maxN: 1,
      maxReferenceImages: 10,
      transparentBackground: true
    })
  },
  {
    id: 'doubao-seedream-4-0-260415',
    label: 'Seedream 4.0',
    description:
      'Seedream 4.0 支持更高 4K 档位与组图（关联多图）输出，适合需要一批风格一致画面的创作。',
    features: [
      '文生图 / 参考图生图（最多 14 张）',
      '分辨率：1K、2K、4K 或自定义像素',
      '组图输出（最多 4 张关联图）',
      '负面提示词、随机种子'
    ],
    params: seedreamImageParams({
      sizes: SEEDREAM_40_SIZES,
      defaultSize: '2K',
      maxN: 4,
      maxReferenceImages: 14
    })
  }
]

const VIDEO_MODELS: AiCatalogModel[] = [
  {
    id: 'doubao-seedance-2-5-260628',
    label: 'Seedance 2.5',
    params: seedanceParams({
      maxDuration: 30,
      resolutions: ['480p', '720p', '1080p', '4k']
    })
  },
  {
    id: 'doubao-seedance-2-5-flash-261115',
    label: 'Seedance 2.5 Flash',
    params: seedanceParams({
      maxDuration: 30,
      resolutions: ['480p', '720p']
    })
  },
  {
    id: 'doubao-seedance-2-0-260128',
    label: 'Seedance 2.0',
    params: seedanceParams({
      maxDuration: 15,
      resolutions: ['480p', '720p', '1080p', '4k']
    })
  },
  {
    id: 'doubao-seedance-2-0-fast-260128',
    label: 'Seedance 2.0 Fast',
    params: seedanceParams({
      maxDuration: 15,
      resolutions: ['480p', '720p']
    })
  },
  {
    id: 'doubao-seedance-2-0-mini-260615',
    label: 'Seedance 2.0 Mini',
    params: seedanceParams({
      maxDuration: 15,
      resolutions: ['480p', '720p']
    })
  },
  {
    id: 'doubao-seedance-1-5-pro-251215',
    label: 'Seedance 1.5 Pro',
    params: seedanceParams({
      maxDuration: 15,
      resolutions: [],
      omni: false
    })
  }
]

/** 参考视频 data URL 上限，避免撑爆请求体 */
const MAX_REF_VIDEO_BYTES = 25 * 1024 * 1024
const MAX_REF_AUDIO_BYTES = 15 * 1024 * 1024

/**
 * 火山方舟（Volcengine Ark）：
 * - Chat / 图片：OpenAI 兼容 `/chat/completions`、`/images/generations`
 * - 视频：异步 `/contents/generations/tasks` + 轮询
 */
export const volcengineProvider: AiProvider = {
  id: 'volcengine',
  label: '火山方舟',
  capabilities: ['chat', 'image', 'video'],
  defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  defaultModels: {
    chat: 'doubao-seed-1-6-251015',
    image: 'doubao-seedream-5-5-261028',
    video: 'doubao-seedance-2-5-260628'
  },
  modelCatalog: {
    chat: [...CHAT_MODELS],
    image: [...IMAGE_MODELS],
    video: VIDEO_MODELS
  },

  async ping(ctx) {
    await fetchJson(`${trim(ctx.baseUrl)}/models`, {
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      signal: ctx.signal,
      timeoutMs: 20_000
    })
  },

  async chat(req: AiChatRequest, ctx: AiRequestContext): Promise<AiChatResult> {
    const data = await fetchJson<{
      choices?: Array<{ message?: { content?: string } }>
      model?: string
    }>(`${trim(ctx.baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body: {
        model: req.model,
        messages: req.messages,
        temperature: req.temperature ?? 0.7,
        // 深度思考模型默认关闭，降低脚本生成延迟
        thinking: { type: 'disabled' }
      },
      signal: ctx.signal
    })
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) throw new AiError('火山方舟未返回有效文本', 'EMPTY_RESPONSE')
    return { text, model: data.model || req.model, providerId: 'volcengine' }
  },

  async generateImage(
    req: AiImageGenerateRequest,
    ctx: AiRequestContext
  ): Promise<{ images: AiBinaryResult[] }> {
    const catalog = IMAGE_MODELS.find((m) => m.id === req.model)
    const imageParams = catalog?.params as AiImageModelParams | undefined
    const maxRefs = imageParams?.maxReferenceImages ?? 0
    const maxN = imageParams?.n.max ?? 1
    const n = Math.min(Math.max(req.n ?? 1, 1), maxN)
    const refs = resolveReferenceImagePaths(req, maxRefs)

    const body: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt,
      size: mapImageSize(req.size || imageParams?.defaultSize),
      response_format: 'b64_json',
      watermark: false
    }

    // Seedream 5.5 不支持组图；4.0 用 sequential 生成关联多图
    if (isSeedream40(req.model) && n > 1) {
      body.sequential_image_generation = 'auto'
      body.sequential_image_generation_options = { max_images: n }
    } else {
      body.n = 1
    }

    if (req.negativePrompt) {
      body.negative_prompt = req.negativePrompt
    }
    if (req.seed != null) {
      body.seed = req.seed
    }
    if (refs.length === 1) {
      body.image = fileToDataUrl(refs[0])
    } else if (refs.length > 1) {
      body.image = refs.map((p) => fileToDataUrl(p))
    }
    if (imageParams?.transparentBackground && req.background === 'transparent') {
      body.background = 'transparent'
      body.output_format = 'png'
    }

    const data = await fetchJson<{
      data?: Array<{ b64_json?: string; url?: string }>
      error?: { message?: string }
    }>(`${trim(ctx.baseUrl)}/images/generations`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body,
      signal: ctx.signal,
      timeoutMs: 180_000
    })

    const images: AiBinaryResult[] = []
    for (const item of data.data || []) {
      if (item.b64_json) {
        images.push({
          bytes: Buffer.from(item.b64_json, 'base64'),
          mime: 'image/png',
          ext: 'png'
        })
      } else if (item.url) {
        images.push({
          bytes: await fetchBinary(item.url, { signal: ctx.signal }),
          mime: 'image/png',
          ext: 'png'
        })
      }
    }
    if (!images.length) {
      throw new AiError(data.error?.message || '火山方舟图片生成无结果', 'EMPTY_RESPONSE')
    }
    return { images }
  },

  async generateVideo(req: AiVideoGenerateRequest, ctx: AiRequestContext): Promise<AiJobHandle> {
    const catalog = VIDEO_MODELS.find((m) => m.id === req.model)
    const params = catalog?.params as AiVideoModelParams | undefined
    const inputMode = resolveInputMode(req, params)
    const content: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: req.prompt
      }
    ]

    if (inputMode === 'first_frame' || inputMode === 'first_last_frame') {
      const first = req.imagePath
      if (!first) throw new AiError('首帧图生需要选择参考图', 'INVALID_INPUT')
      content.push({
        type: 'image_url',
        image_url: { url: fileToDataUrl(first) },
        role: 'first_frame'
      })
      if (inputMode === 'first_last_frame') {
        if (!req.lastFramePath) throw new AiError('首尾帧模式需要选择尾帧图', 'INVALID_INPUT')
        content.push({
          type: 'image_url',
          image_url: { url: fileToDataUrl(req.lastFramePath) },
          role: 'last_frame'
        })
      }
    } else if (inputMode === 'omni') {
      const refs = req.referenceImagePaths || []
      for (const p of refs.slice(0, params?.refs.maxReferenceImages ?? 4)) {
        content.push({
          type: 'image_url',
          image_url: { url: fileToDataUrl(p) },
          role: 'reference_image'
        })
      }
      if (req.referenceVideoPath) {
        content.push({
          type: 'video_url',
          video_url: { url: fileToDataUrl(req.referenceVideoPath, MAX_REF_VIDEO_BYTES, '参考视频') },
          role: 'reference_video'
        })
      }
      if (req.referenceAudioPath) {
        content.push({
          type: 'audio_url',
          audio_url: { url: fileToDataUrl(req.referenceAudioPath, MAX_REF_AUDIO_BYTES, '参考音频') },
          role: 'reference_audio'
        })
      }
      const hasOmniRef =
        refs.length > 0 || Boolean(req.referenceVideoPath) || Boolean(req.referenceAudioPath)
      if (!hasOmniRef) {
        throw new AiError('全模态参考至少需要一张参考图、一段参考视频或参考音频', 'INVALID_INPUT')
      }
    }

    const omniType = req.omniReferenceTaskType || 'auto'
    const forceAdaptive =
      (inputMode === 'first_frame' || inputMode === 'first_last_frame') && isSeedance25(req.model)
        ? true
        : inputMode === 'omni' && (omniType === 'edit' || omniType === 'extend')

    let duration = params
      ? clampVideoDurationSec(req.durationSec, params)
      : clampVideoDuration(req.durationSec, req.model)
    let ratio = req.aspectRatio || (params?.aspectRatios[0] ?? '16:9')

    if (inputMode === 'omni' && omniType === 'edit') {
      duration = -1
      ratio = 'adaptive'
      if (!req.referenceVideoPath) {
        throw new AiError('视频编辑任务需要参考视频', 'INVALID_INPUT')
      }
    } else if (inputMode === 'omni' && omniType === 'extend') {
      ratio = 'adaptive'
      if (!req.referenceVideoPath) {
        throw new AiError('视频延长任务需要参考视频', 'INVALID_INPUT')
      }
    } else if (forceAdaptive) {
      ratio = 'adaptive'
    }

    const body: Record<string, unknown> = {
      model: req.model,
      content,
      ratio,
      duration,
      watermark: false
    }

    const resolution = pickResolution(req.resolution, params)
    if (resolution) body.resolution = resolution

    if (inputMode === 'omni' && params?.omniTaskTypes?.length) {
      body.omni_reference_task_type = omniType
    }

    const data = await fetchJson<{
      id?: string
      error?: { message?: string; code?: string }
      message?: string
    }>(`${trim(ctx.baseUrl)}/contents/generations/tasks`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body,
      signal: ctx.signal
    })

    const taskId = data.id
    if (!taskId) {
      throw new AiError(
        data.error?.message || data.message || '火山方舟视频任务创建失败',
        'CREATE_FAILED'
      )
    }
    return {
      remoteJobId: taskId,
      providerId: 'volcengine',
      status: 'queued',
      message: '火山方舟视频任务已提交'
    }
  },

  async pollVideo(remoteJobId, ctx): Promise<AiJobHandle> {
    const data = await fetchJson<{
      id?: string
      status?: string
      content?: { video_url?: string }
      error?: { message?: string; code?: string }
    }>(`${trim(ctx.baseUrl)}/contents/generations/tasks/${encodeURIComponent(remoteJobId)}`, {
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      signal: ctx.signal
    })

    const st = (data.status || '').toLowerCase()
    if (st === 'succeeded' || st === 'success') {
      const url = data.content?.video_url
      if (!url) throw new AiError('火山方舟成功但无视频地址', 'EMPTY_RESPONSE')
      return {
        remoteJobId,
        providerId: 'volcengine',
        status: 'succeeded',
        resultUrl: url,
        percent: 100
      }
    }
    if (st === 'failed' || st === 'expired' || st === 'cancelled') {
      return {
        remoteJobId,
        providerId: 'volcengine',
        status: 'failed',
        error: data.error?.message || `火山方舟任务失败（${st}）`
      }
    }
    return {
      remoteJobId,
      providerId: 'volcengine',
      status: st === 'queued' ? 'queued' : 'running',
      percent: st === 'queued' ? 20 : 50,
      message: `火山方舟状态：${st || 'processing'}`
    }
  }
}

function resolveInputMode(
  req: AiVideoGenerateRequest,
  params?: AiVideoModelParams
): AiVideoInputMode {
  if (req.inputMode && (!params || params.inputModes.includes(req.inputMode))) {
    return req.inputMode
  }
  if (req.referenceVideoPath || req.referenceAudioPath || (req.referenceImagePaths?.length ?? 0) > 0) {
    return 'omni'
  }
  if (req.imagePath && req.lastFramePath) return 'first_last_frame'
  if (req.imagePath) return 'first_frame'
  return 'text'
}

function pickResolution(requested: string | undefined, params?: AiVideoModelParams): string | undefined {
  const list = params?.resolutions
  if (!list?.length) return undefined
  if (requested && list.includes(requested)) return requested
  return list.includes('720p') ? '720p' : list[0]
}

function isSeedance25(model?: string): boolean {
  const id = (model || '').toLowerCase()
  return id.includes('seedance-2-5') || id.includes('seedance-2.5')
}

/** UI 常用尺寸 → 方舟接受的 1K/1.5K/2K/4K 或像素串 */
export function mapImageSize(size?: string): string {
  const raw = (size || '2K').trim()
  const lower = raw.toLowerCase()
  if (lower === '1024x1024' || lower === '1024*1024') return '2K'
  if (lower === '1.5k') return '1.5K'
  if (lower === '1k' || lower === '2k' || lower === '4k') return lower.toUpperCase()
  if (/^\d+x\d+$/i.test(raw) || /^\d+\*\d+$/.test(raw)) return raw.replace('*', 'x')
  return raw
}

function isSeedream40(model?: string): boolean {
  const id = (model || '').toLowerCase()
  return id.includes('seedream-4-0') || id.includes('seedream-4.0')
}

/** Seedance 2.5 系列最长 30 秒，其余 15 秒 */
export function maxVideoDurationForModel(model?: string): number {
  const id = (model || '').toLowerCase()
  if (id.includes('seedance-2-5') || id.includes('seedance-2.5')) return 30
  return 15
}

export function clampVideoDuration(sec?: number, model?: string): number {
  if (sec === -1) return -1
  const max = maxVideoDurationForModel(model)
  const n = sec ?? 5
  if (n < 4) return 4
  if (n > max) return max
  return Math.round(n)
}

function fileToDataUrl(filePath: string, maxBytes?: number, label = '参考文件'): string {
  if (maxBytes != null) {
    const size = statSync(filePath).size
    if (size > maxBytes) {
      throw new AiError(
        `${label}过大（${Math.round(size / 1024 / 1024)}MB），请压缩到 ${Math.round(maxBytes / 1024 / 1024)}MB 以内`,
        'INVALID_INPUT'
      )
    }
  }
  const buf = readFileSync(filePath)
  const ext = extname(filePath).replace('.', '').toLowerCase() || 'png'
  const mime = mimeForExt(ext)
  return `data:${mime};base64,${buf.toString('base64')}`
}

function mimeForExt(ext: string): string {
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'gif') return 'image/gif'
  if (ext === 'bmp') return 'image/bmp'
  if (ext === 'mp4') return 'video/mp4'
  if (ext === 'mov') return 'video/quicktime'
  if (ext === 'webm') return 'video/webm'
  if (ext === 'mp3') return 'audio/mpeg'
  if (ext === 'wav') return 'audio/wav'
  if (ext === 'm4a') return 'audio/mp4'
  if (ext === 'aac') return 'audio/aac'
  if (ext === 'ogg') return 'audio/ogg'
  return 'image/png'
}

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}
