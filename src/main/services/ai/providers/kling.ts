import type { AiVideoGenerateRequest } from '../../../../shared/types'
import { authHeaders, fetchJson } from '../http'
import type { AiJobHandle, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

/** 可灵视频生成（文生 / 图生） */
export const klingProvider: AiProvider = {
  id: 'kling',
  label: '可灵',
  capabilities: ['video'],
  defaultBaseUrl: 'https://api.klingai.com/v1',
  defaultModels: {
    video: 'kling-v1'
  },

  async ping(ctx) {
    // 可灵无统一 models 列表时，用空 OPTIONS/轻请求探测授权头是否可走网络
    await fetchJson(`${trim(ctx.baseUrl)}/videos/text2video`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body: { model_name: 'kling-v1', prompt: 'ping', cfg_scale: 0.5, mode: 'std', duration: '5' },
      signal: ctx.signal,
      timeoutMs: 15_000
    }).catch((err) => {
      // 400/422 也算连通（鉴权已过）；401 再抛
      if (err instanceof AiError && err.status && err.status !== 401 && err.status < 500) {
        return
      }
      throw err
    })
  },

  async generateVideo(req: AiVideoGenerateRequest, ctx: AiRequestContext): Promise<AiJobHandle> {
    const path = req.imagePath ? '/videos/image2video' : '/videos/text2video'
    const body: Record<string, unknown> = {
      model_name: req.model,
      prompt: req.prompt,
      duration: String(req.durationSec ?? 5),
      aspect_ratio: req.aspectRatio || '16:9',
      mode: 'std'
    }
    if (req.imagePath) {
      // 简化：调用方若走代理可转 data URL；直连需公网 URL，此处传本地路径供代理消费
      body.image = req.imagePath
    }
    const data = await fetchJson<{
      data?: { task_id?: string }
      code?: number
      message?: string
    }>(`${trim(ctx.baseUrl)}${path}`, {
      method: 'POST',
      headers: authHeaders(ctx.apiKey, ctx.accessToken),
      body,
      signal: ctx.signal
    })
    const taskId = data.data?.task_id
    if (!taskId) throw new AiError(data.message || '可灵任务创建失败', 'CREATE_FAILED')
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

function trim(url: string): string {
  return url.replace(/\/+$/, '')
}
