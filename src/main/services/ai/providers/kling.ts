import type { AiVideoGenerateRequest, AiVideoModelParams } from '../../../../shared/types'
import { clampVideoDurationSec } from '../../../../shared/ai-video-params'
import { authHeaders, fetchJson } from '../http'
import type { AiCatalogModel, AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

const KLING_MODES = [
  { id: 'std', label: '标准 720p' },
  { id: 'pro', label: '高清 1080p' }
]

function klingParams(opts: { min: number; max: number; defaultSec?: number }): AiVideoModelParams {
  return {
    durationSec: {
      min: opts.min,
      max: opts.max,
      default: opts.defaultSec ?? 5
    },
    aspectRatios: ['16:9', '9:16', '1:1'],
    modes: [...KLING_MODES],
    refs: { firstFrame: true },
    inputModes: ['text', 'first_frame']
  }
}

/** 可灵当前可用视频模型（kling-v1 已下线，勿再默认） */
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
    params: klingParams({ min: 3, max: 15 })
  }
]

/** 可灵视频生成（文生 / 图生） */
export const klingProvider: AiProvider = {
  id: 'kling',
  label: '可灵',
  capabilities: ['video'],
  defaultBaseUrl: 'https://api.klingai.com/v1',
  defaultModels: {
    video: 'kling-v2-6'
  },
  modelCatalog: {
    video: KLING_VIDEO_MODELS
  },

  async ping(ctx) {
    // 可灵无统一 models 列表时，用轻请求探测授权；400/422 也算连通
    await fetchJson(`${trim(ctx.baseUrl)}/videos/text2video`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body: {
        model_name: 'kling-v2-6',
        prompt: 'ping',
        cfg_scale: 0.5,
        mode: 'std',
        duration: '5'
      },
      signal: ctx.signal,
      timeoutMs: 15_000
    }).catch((err) => {
      if (err instanceof AiError && err.status && err.status !== 401 && err.status < 500) {
        return
      }
      throw err
    })
  },

  async generateVideo(req: AiVideoGenerateRequest, ctx: AiRequestContext): Promise<AiJobHandle> {
    const catalog = KLING_VIDEO_MODELS.find((m) => m.id === normalizeKlingModel(req.model))
    const params = catalog?.params
    const useImage =
      req.inputMode === 'first_frame' ||
      (!req.inputMode && Boolean(req.imagePath)) ||
      (req.inputMode !== 'text' && Boolean(req.imagePath))
    const path = useImage ? '/videos/image2video' : '/videos/text2video'
    const modelName = normalizeKlingModel(req.model)
    const duration = params
      ? clampVideoDurationSec(req.durationSec, params)
      : Math.min(10, Math.max(5, req.durationSec ?? 5))
    const mode =
      req.mode && params?.modes?.some((m) => m.id === req.mode) ? req.mode : 'std'

    const body: Record<string, unknown> = {
      model_name: modelName,
      prompt: req.prompt,
      duration: String(duration),
      mode
    }
    if (!useImage) {
      body.aspect_ratio = req.aspectRatio || '16:9'
    }
    if (useImage) {
      if (!req.imagePath) throw new AiError('图生视频需要选择参考图', 'INVALID_INPUT')
      // 简化：调用方若走代理可转 data URL；直连需公网 URL，此处传本地路径供代理消费
      body.image = req.imagePath
    }
    let data: {
      data?: { task_id?: string }
      code?: number
      message?: string
    }
    try {
      data = await fetchJson(`${trim(ctx.baseUrl)}${path}`, {
        method: 'POST',
        headers: authHeaders(ctx.apiKey, ctx.accessToken),
        body,
        signal: ctx.signal
      })
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err)
      if (/model not exist/i.test(raw)) {
        throw new AiError(
          `可灵模型不可用（${modelName}）。请换用 V2.6 / V1.6 等当前模型，或确认账号已开通该模型。`,
          'CREATE_FAILED',
          err instanceof AiError ? err.status : undefined
        )
      }
      throw err
    }
    const taskId = data.data?.task_id
    if (!taskId) {
      const msg = data.message || '可灵任务创建失败'
      throw new AiError(
        /model not exist/i.test(msg)
          ? `可灵模型不可用（${modelName}）。请换用 V2.6 / V1.6 等当前模型，或确认账号已开通该模型。`
          : msg,
        'CREATE_FAILED'
      )
    }
    return {
      remoteJobId: taskId,
      providerId: 'kling',
      status: 'queued',
      message: '可灵任务已提交'
    }
  },

  async pollVideo(remoteJobId, ctx): Promise<AiJobHandle> {
    const data = await fetchJson<{
      data?: {
        task_status?: string
        task_result?: { videos?: Array<{ url?: string }> }
      }
      message?: string
    }>(`${trim(ctx.baseUrl)}/videos/${remoteJobId}`, {
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      signal: ctx.signal
    })
    const st = (data.data?.task_status || '').toLowerCase()
    if (st === 'succeed' || st === 'succeeded' || st === 'success') {
      const url = data.data?.task_result?.videos?.[0]?.url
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
        error: data.message || '可灵任务失败'
      }
    }
    return {
      remoteJobId,
      providerId: 'kling',
      status: 'running',
      percent: 45,
      message: `可灵状态：${st || 'processing'}`
    }
  }
}

function normalizeKlingModel(model: string): string {
  const id = model.trim()
  if (!id || id === 'kling-v1') return 'kling-v2-6'
  return id
}

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}
