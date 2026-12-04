import type {
  AiAudioGenerateRequest,
  AiChatRequest,
  AiChatResult,
  AiImageGenerateRequest,
  AiVideoGenerateRequest
} from '../../../../shared/types'
import { authHeaders, fetchBinary, fetchJson } from '../http'
import type { AiBinaryResult, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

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
    video: 'wanx-v1-video'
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
    const created = await fetchJson<{
      output?: { task_id?: string }
      message?: string
    }>(`${taskBase}/services/aigc/video-generation/video-synthesis`, {
      method: 'POST',
      headers: {
        ...authHeaders(ctx.apiKey, ctx.accessToken),
        'X-DashScope-Async': 'enable'
      },
      body: {
        model: req.model,
        input: {
          prompt: req.prompt,
          ...(req.imagePath ? { img_url: `file://${req.imagePath}` } : {})
        },
        parameters: {
          duration: req.durationSec ?? 5,
          aspect_ratio: req.aspectRatio || '16:9'
        }
      },
      signal: ctx.signal
    })
    const taskId = created.output?.task_id
    if (!taskId) throw new AiError(created.message || '通义视频任务创建失败', 'CREATE_FAILED')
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
