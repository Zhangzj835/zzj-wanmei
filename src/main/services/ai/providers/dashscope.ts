import type {
  AiAudioGenerateRequest,
  AiChatRequest,
  AiChatResult,
  AiImageGenerateRequest,
  AiVideoGenerateRequest,
  AiVideoModelParams
} from '../../../../shared/types'
import { clampVideoDurationSec } from '../../../../shared/ai-video-params'
import { authHeaders, fetchBinary, fetchJson } from '../http'
import type { AiBinaryResult, AiCatalogModel, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

function wanT2vParams(opts: {
  min: number
  max: number
  defaultSec?: number
  resolutions: string[]
  aspectRatios?: string[]
}): AiVideoModelParams {
  return {
    durationSec: {
      min: opts.min,
      max: opts.max,
      default: opts.defaultSec ?? Math.min(5, opts.max)
    },
    aspectRatios: opts.aspectRatios || ['16:9', '9:16', '1:1', '4:3', '3:4'],
    resolutions: opts.resolutions,
    refs: {},
    inputModes: ['text']
  }
}

function wanI2vParams(opts: {
  min: number
  max: number
  defaultSec?: number
  resolutions: string[]
}): AiVideoModelParams {
  return {
    durationSec: {
      min: opts.min,
      max: opts.max,
      default: opts.defaultSec ?? Math.min(5, opts.max)
    },
    aspectRatios: [],
    resolutions: opts.resolutions,
    refs: { firstFrame: true },
    inputModes: ['first_frame']
  }
}

const DASHSCOPE_VIDEO_MODELS: AiCatalogModel[] = [
  {
    id: 'wanx2.1-t2v-plus',
    label: '万相 2.1 文生视频 Plus',
    params: wanT2vParams({ min: 5, max: 5, resolutions: ['720P'] })
  },
  {
    id: 'wanx2.1-t2v-turbo',
    label: '万相 2.1 文生视频 Turbo',
    params: wanT2vParams({ min: 5, max: 5, resolutions: ['480P', '720P'] })
  },
  {
    id: 'wan2.2-t2v-plus',
    label: '万相 2.2 文生视频 Plus',
    params: wanT2vParams({ min: 5, max: 5, resolutions: ['480P', '1080P'] })
  },
  {
    id: 'wan2.5-t2v-preview',
    label: '万相 2.5 文生视频 Preview',
    params: wanT2vParams({ min: 5, max: 10, resolutions: ['480P', '720P', '1080P'] })
  },
  {
    id: 'wan2.6-t2v',
    label: '万相 2.6 文生视频',
    params: wanT2vParams({ min: 2, max: 15, resolutions: ['720P', '1080P'] })
  },
  {
    id: 'wanx2.1-i2v-plus',
    label: '万相 2.1 图生视频 Plus',
    params: wanI2vParams({ min: 5, max: 5, resolutions: ['720P'] })
  },
  {
    id: 'wanx2.1-i2v-turbo',
    label: '万相 2.1 图生视频 Turbo',
    params: wanI2vParams({ min: 3, max: 5, resolutions: ['480P', '720P'] })
  },
  {
    id: 'wan2.5-i2v-preview',
    label: '万相 2.5 图生视频 Preview',
    params: wanI2vParams({ min: 5, max: 10, resolutions: ['480P', '720P', '1080P'] })
  },
  {
    id: 'wan2.6-i2v',
    label: '万相 2.6 图生视频',
    params: wanI2vParams({ min: 2, max: 15, resolutions: ['720P', '1080P'] })
  }
]

/**
 * 通义（DashScope）兼容层：
 * - Chat / TTS：走 OpenAI 兼容模式 base
 * - 万相图片 / 视频：走官方异步任务协议（简化）
 */
export const dashscopeProvider: AiProvider = {
  id: 'dashscope',
  label: '通义千问 / 万相',
  capabilities: ['chat', 'image', 'audio', 'video'],
  defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  defaultModels: {
    chat: 'qwen-plus',
    image: 'wanx-v1',
    audio: 'qwen3-tts-flash',
    video: 'wanx2.1-t2v-plus'
  },
  modelCatalog: {
    video: DASHSCOPE_VIDEO_MODELS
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
        temperature: req.temperature ?? 0.7
      },
      signal: ctx.signal
    })
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) throw new AiError('通义未返回有效文本', 'EMPTY_RESPONSE')
    return { text, model: data.model || req.model, providerId: 'dashscope' }
  },

  async generateImage(
    req: AiImageGenerateRequest,
    ctx: AiRequestContext
  ): Promise<AiJobHandle | { images: AiBinaryResult[] }> {
    // 优先 OpenAI 兼容 images（部分 DashScope 开通）
    try {
      const data = await fetchJson<{
        data?: Array<{ b64_json?: string; url?: string }>
      }>(`${trim(ctx.baseUrl)}/images/generations`, {
        method: 'POST',
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        body: {
          model: req.model,
          prompt: req.prompt,
          n: req.n ?? 1,
          size: req.size || '1024*1024',
          negative_prompt: req.negativePrompt
        },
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
      if (images.length) return { images }
    } catch {
      /* fall through to async task API */
    }

    const taskBase = dashscopeTaskBase(ctx.baseUrl)
    const created = await fetchJson<{
      output?: { task_id?: string }
      code?: string
      message?: string
    }>(`${taskBase}/services/aigc/text2image/image-synthesis`, {
      method: 'POST',
      headers: {
        ...authHeaders(ctx.apiKey, ctx.accessToken),
        'X-DashScope-Async': 'enable'
      },
      body: {
        model: req.model,
        input: { prompt: req.prompt, negative_prompt: req.negativePrompt },
        parameters: { size: (req.size || '1024*1024').replace('x', '*'), n: req.n ?? 1 }
      },
      signal: ctx.signal
    })
    const taskId = created.output?.task_id
    if (!taskId) {
      throw new AiError(created.message || '通义图片任务创建失败', 'CREATE_FAILED')
    }
    return {
      remoteJobId: taskId,
      providerId: 'dashscope',
      status: 'queued',
      message: '通义图片任务已提交'
    }
  },

  async pollImage(remoteJobId, ctx): Promise<AiJobHandle> {
    return pollDashscopeTask(remoteJobId, ctx, 'image')
  },

  async generateAudio(
    req: AiAudioGenerateRequest,
    ctx: AiRequestContext
  ): Promise<AiBinaryResult> {
    // 通义没有 OpenAI 兼容 /audio/speech（会 404）；走官方 TTS HTTP
    const format = req.format || 'mp3'
    const model = req.model || 'qwen3-tts-flash'
    const voice = mapDashscopeVoice(req.voice, model)
    const taskBase = dashscopeTaskBase(ctx.baseUrl)

    if (model.toLowerCase().startsWith('cosyvoice')) {
      const data = await fetchJson<{
        output?: { audio?: { url?: string; data?: string } }
        message?: string
        code?: string
      }>(`${taskBase}/services/audio/tts/SpeechSynthesizer`, {
        method: 'POST',
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        body: {
          model,
          input: {
            text: req.text,
            voice,
            format,
            sample_rate: 22050,
            rate: req.speed ?? 1
          }
        },
        signal: ctx.signal,
        timeoutMs: 120_000
      })
      return await materializeDashscopeAudio(data, format, ctx.signal)
    }

    const data = await fetchJson<{
      output?: { audio?: { url?: string; data?: string } }
      message?: string
      code?: string
    }>(`${taskBase}/services/aigc/multimodal-generation/generation`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body: {
        model,
        input: {
          text: req.text,
          voice,
          language_type: 'Chinese'
        }
      },
      signal: ctx.signal,
      timeoutMs: 120_000
    })
    return await materializeDashscopeAudio(data, format, ctx.signal)
  },

  async generateVideo(req: AiVideoGenerateRequest, ctx: AiRequestContext): Promise<AiJobHandle> {
    const taskBase = dashscopeTaskBase(ctx.baseUrl)
    const model = normalizeDashscopeVideoModel(req.model)
    const catalog = DASHSCOPE_VIDEO_MODELS.find((m) => m.id === model)
    const params = catalog?.params
    const isI2v =
      /i2v/i.test(model) ||
      req.inputMode === 'first_frame' ||
      (params?.inputModes.includes('first_frame') === true &&
        params.inputModes.includes('text') !== true)

    if (isI2v && !req.imagePath) {
      throw new AiError('图生视频需要选择参考图（首帧）', 'INVALID_INPUT')
    }

    const duration = params
      ? clampVideoDurationSec(req.durationSec, params)
      : (req.durationSec ?? 5)
    const resolution = pickDashscopeResolution(req.resolution, params)

    const parameters: Record<string, unknown> = {
      duration
    }
    if (isI2v) {
      parameters.resolution = resolution
    } else {
      parameters.size = dashscopeVideoSize(req.aspectRatio, resolution)
    }

    const created = await fetchJson<{
      output?: { task_id?: string }
      message?: string
      code?: string
    }>(`${taskBase}/services/aigc/video-generation/video-synthesis`, {
      method: 'POST',
      headers: {
        ...authHeaders(ctx.apiKey, ctx.accessToken),
        'X-DashScope-Async': 'enable'
      },
      body: {
        model,
        input: {
          prompt: req.prompt,
          ...(isI2v && req.imagePath ? { img_url: `file://${req.imagePath}` } : {})
        },
        parameters
      },
      signal: ctx.signal
    })
    const taskId = created.output?.task_id
    if (!taskId) {
      const msg = created.message || created.code || '通义视频任务创建失败'
      throw new AiError(
        /model not exist|invalid.*model|模型/i.test(msg)
          ? `通义视频模型不可用（${model}）。请确认已开通万相视频，或换用其他型号。`
          : msg,
        'CREATE_FAILED'
      )
    }
    return {
      remoteJobId: taskId,
      providerId: 'dashscope',
      status: 'queued',
      message: '通义视频任务已提交'
    }
  },

  async pollVideo(remoteJobId, ctx): Promise<AiJobHandle> {
    return pollDashscopeTask(remoteJobId, ctx, 'video')
  }
}

async function pollDashscopeTask(
  taskId: string,
  ctx: AiRequestContext,
  kind: 'image' | 'video'
): Promise<AiJobHandle> {
  const taskBase = dashscopeTaskBase(ctx.baseUrl)
  const data = await fetchJson<{
    output?: {
      task_status?: string
      results?: Array<{ url?: string }>
      video_url?: string
      message?: string
      code?: string
    }
    request_id?: string
  }>(`${taskBase}/tasks/${taskId}`, {
    headers: authHeaders(ctx.apiKey, ctx.accessToken),
    signal: ctx.signal
  })
  const status = (data.output?.task_status || '').toUpperCase()
  if (status === 'SUCCEEDED' || status === 'SUCCESS') {
    if (kind === 'video') {
      const url = data.output?.video_url || data.output?.results?.[0]?.url
      if (!url) throw new AiError('通义视频成功但无下载地址', 'EMPTY_RESPONSE')
      return {
        remoteJobId: taskId,
        providerId: 'dashscope',
        status: 'succeeded',
        resultUrl: url,
        percent: 100
      }
    }
    const urls = (data.output?.results || []).map((r) => r.url).filter(Boolean) as string[]
    if (!urls.length) throw new AiError('通义图片成功但无下载地址', 'EMPTY_RESPONSE')
    return {
      remoteJobId: taskId,
      providerId: 'dashscope',
      status: 'succeeded',
      resultUrls: urls,
      percent: 100
    }
  }
  if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
    return {
      remoteJobId: taskId,
      providerId: 'dashscope',
      status: 'failed',
      error: data.output?.message || '通义任务失败'
    }
  }
  return {
    remoteJobId: taskId,
    providerId: 'dashscope',
    status: 'running',
    percent: 40,
    message: `通义任务状态：${status || 'PENDING'}`
  }
}

function dashscopeTaskBase(compatibleBase: string): string {
  // compatible-mode/v1 → 官方 API 根
  if (compatibleBase.includes('dashscope.aliyuncs.com')) {
    return 'https://dashscope.aliyuncs.com/api/v1'
  }
  // 自建代理：假定 /api/v1 与 compatible 同主机
  try {
    const u = new URL(compatibleBase)
    return `${u.origin}/api/v1`
  } catch {
    return compatibleBase.replace(/\/compatible-mode\/v1\/?$/, '/api/v1')
  }
}

function normalizeDashscopeVideoModel(model: string): string {
  const id = model.trim()
  if (!id || id === 'wanx-v1-video' || id === 'wanx-v1') return 'wanx2.1-t2v-plus'
  return id
}

function pickDashscopeResolution(
  requested: string | undefined,
  params?: AiVideoModelParams
): string {
  const list = params?.resolutions || ['720P']
  const norm = (requested || '').toUpperCase().replace(/p$/, 'P')
  if (norm && list.some((r) => r.toUpperCase() === norm)) {
    return list.find((r) => r.toUpperCase() === norm) || list[0]
  }
  if (list.includes('720P')) return '720P'
  return list[0]
}

/** 文生：分辨率档 + 比例 → 万相 size（宽*高） */
export function dashscopeVideoSize(aspectRatio?: string, resolution?: string): string {
  const tier = (resolution || '720P').toUpperCase()
  const table: Record<string, Record<string, string>> = {
    '480P': {
      '16:9': '832*480',
      '9:16': '480*832',
      '1:1': '624*624'
    },
    '720P': {
      '16:9': '1280*720',
      '9:16': '720*1280',
      '1:1': '960*960',
      '4:3': '1088*832',
      '3:4': '832*1088'
    },
    '1080P': {
      '16:9': '1920*1080',
      '9:16': '1080*1920',
      '1:1': '1440*1440',
      '4:3': '1632*1248',
      '3:4': '1248*1632'
    }
  }
  const byRatio = table[tier] || table['720P']
  const ratio = aspectRatio || '16:9'
  return byRatio[ratio] || byRatio['16:9'] || '1280*720'
}

function mapDashscopeVoice(voice: string | undefined, model: string): string {
  const v = (voice || '').trim()
  if (model.toLowerCase().startsWith('cosyvoice')) {
    const qwenVoices = new Set([
      'Cherry',
      'Serena',
      'Ethan',
      'Chelsie',
      'Momo',
      'Vivian',
      'Moon',
      'Kai',
      'Bella',
      'Jennifer',
      'Ryan',
      'Sunny',
      'Kiki',
      'alloy',
      'echo',
      'fable',
      'onyx',
      'nova',
      'shimmer'
    ])
    if (!v || qwenVoices.has(v)) return 'longanyang'
    return v
  }
  // qwen3-tts-*：官方音色如 Cherry；旧 CosyVoice / OpenAI 名做映射
  const openaiToQwen: Record<string, string> = {
    alloy: 'Cherry',
    echo: 'Ethan',
    fable: 'Chelsie',
    onyx: 'Ethan',
    nova: 'Serena',
    shimmer: 'Cherry',
    longxiaochun: 'Cherry',
    longanyang: 'Ethan'
  }
  if (!v) return 'Cherry'
  return openaiToQwen[v] || v
}

async function materializeDashscopeAudio(
  data: {
    output?: { audio?: { url?: string; data?: string } }
    message?: string
    code?: string
  },
  preferredFormat: string,
  signal?: AbortSignal
): Promise<AiBinaryResult> {
  if (data.code && data.message) {
    throw new AiError(data.message, 'PROVIDER')
  }
  const audio = data.output?.audio
  if (audio?.data) {
    const bytes = Buffer.from(audio.data, 'base64')
    const ext = preferredFormat === 'wav' ? 'wav' : 'mp3'
    return {
      bytes,
      mime: ext === 'wav' ? 'audio/wav' : 'audio/mpeg',
      ext
    }
  }
  const url = audio?.url
  if (!url) {
    throw new AiError(data.message || '通义语音合成未返回音频', 'EMPTY_RESPONSE')
  }
  const bytes = await fetchBinary(url, { signal, timeoutMs: 120_000 })
  const fromUrl = url.includes('.wav') ? 'wav' : url.includes('.mp3') ? 'mp3' : preferredFormat
  const ext = fromUrl === 'wav' ? 'wav' : 'mp3'
  return {
    bytes,
    mime: ext === 'wav' ? 'audio/wav' : 'audio/mpeg',
    ext
  }
}

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}
