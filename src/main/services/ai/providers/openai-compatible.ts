import type {
  AiAudioGenerateRequest,
  AiChatRequest,
  AiChatResult,
  AiImageGenerateRequest,
  AiProviderId
} from '../../../../shared/types'
import { authHeaders, fetchBinary, fetchJson } from '../http'
import type { AiBinaryResult, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>
  model?: string
  error?: { message?: string }
}

interface ImageResponse {
  data?: Array<{ b64_json?: string; url?: string }>
  created?: number
  error?: { message?: string }
}

export function createOpenAiCompatibleProvider(opts: {
  id: AiProviderId
  label: string
  defaultBaseUrl: string
  chatModel: string
  imageModel?: string
  ttsModel?: string
  capabilities: AiProvider['capabilities']
}): AiProvider {
  const provider: AiProvider = {
    id: opts.id,
    label: opts.label,
    capabilities: opts.capabilities,
    defaultBaseUrl: opts.defaultBaseUrl,
    defaultModels: {
      chat: opts.chatModel,
      ...(opts.imageModel ? { image: opts.imageModel } : {}),
      ...(opts.ttsModel ? { audio: opts.ttsModel } : {})
    },

    async ping(ctx) {
      await fetchJson(`${trimSlash(ctx.baseUrl)}/models`, {
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        signal: ctx.signal,
        timeoutMs: 20_000
      })
    },

    async chat(req: AiChatRequest, ctx: AiRequestContext): Promise<AiChatResult> {
      const data = await fetchJson<ChatCompletionResponse>(
        `${trimSlash(ctx.baseUrl)}/chat/completions`,
        {
          method: 'POST',
          headers: authHeaders(ctx.apiKey, ctx.accessToken),
          body: {
            model: req.model,
            messages: req.messages,
            temperature: req.temperature ?? 0.7,
            stream: false
          },
          signal: ctx.signal
        }
      )
      const text = data.choices?.[0]?.message?.content?.trim()
      if (!text) throw new AiError('模型未返回有效文本', 'EMPTY_RESPONSE')
      return { text, model: data.model || req.model, providerId: opts.id }
    },

    async generateImage(
      req: AiImageGenerateRequest,
      ctx: AiRequestContext
    ): Promise<{ images: AiBinaryResult[] }> {
      if (!opts.capabilities.includes('image')) {
        throw new AiError(`${opts.label} 不支持图片生成`, 'UNSUPPORTED')
      }
      const data = await fetchJson<ImageResponse>(`${trimSlash(ctx.baseUrl)}/images/generations`, {
        method: 'POST',
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        body: {
          model: req.model,
          prompt: req.prompt,
          n: req.n ?? 1,
          size: req.size || '1024x1024',
          response_format: 'b64_json'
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
          const bytes = await fetchBinary(item.url, { signal: ctx.signal })
          images.push({ bytes, mime: 'image/png', ext: 'png' })
        }
      }
      if (!images.length) throw new AiError('图片生成无结果', 'EMPTY_RESPONSE')
      return { images }
    },

    async generateAudio(
      req: AiAudioGenerateRequest,
      ctx: AiRequestContext
    ): Promise<AiBinaryResult> {
      if (!opts.capabilities.includes('audio')) {
        throw new AiError(`${opts.label} 不支持语音合成`, 'UNSUPPORTED')
      }
      const format = req.format || 'mp3'
      const voice = resolveCompatibleVoice(opts.id, req.model, req.voice)
      const bytes = await fetchBinary(`${trimSlash(ctx.baseUrl)}/audio/speech`, {
        method: 'POST',
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        body: {
          model: req.model,
          input: req.text,
          voice,
          speed: req.speed ?? 1,
          response_format: format
        },
        signal: ctx.signal,
        timeoutMs: 120_000
      })
      return {
        bytes,
        mime: format === 'wav' ? 'audio/wav' : 'audio/mpeg',
        ext: format
      }
    },

    async inpaint(inputBytes, _maskBytes, prompt, ctx, model) {
      // OpenAI images/edits 需要 multipart；此处用简化路径：以 prompt 引导的 generation 作兜底不可靠。
      // 代理后端可实现真正 edits；直连时提示使用本地 delogo。
      void inputBytes
      void prompt
      void model
      void ctx
      throw new AiError('当前厂商直连暂不支持 AI 局部重绘，请使用本地去水印', 'UNSUPPORTED')
    }
  }
  return provider
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

/** SiliconFlow CosyVoice 要求 voice 形如 `模型:音色` */
function resolveCompatibleVoice(
  providerId: AiProviderId,
  model: string,
  voice?: string
): string {
  if (providerId !== 'siliconflow') {
    return voice || 'alloy'
  }
  const raw = (voice || 'alex').trim()
  if (raw.includes(':') || raw.startsWith('speech:')) return raw
  const openaiMap: Record<string, string> = {
    alloy: 'alex',
    echo: 'benjamin',
    fable: 'charles',
    onyx: 'david',
    nova: 'anna',
    shimmer: 'bella',
    longxiaochun: 'anna'
  }
  const short = openaiMap[raw] || raw
  return `${model}:${short}`
}

export async function pollGenericJob(
  pollUrl: string,
  ctx: AiRequestContext,
  map: (data: Record<string, unknown>) => AiJobHandle
): Promise<AiJobHandle> {
  const data = await fetchJson<Record<string, unknown>>(pollUrl, {
    headers: authHeaders(ctx.apiKey, ctx.accessToken),
    signal: ctx.signal
  })
  return map(data)
}
