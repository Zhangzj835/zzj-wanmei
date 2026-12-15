import { Hono } from 'hono'
import type { AiModel } from '@prisma/client'
import { prisma } from '../../db.js'
import { env } from '../../env.js'
import { HttpError, jsonError } from '../../lib/errors.js'
import { requireUser, type AuthVars } from '../../middleware/auth.js'
import {
  consume,
  ensureBalance,
  estimateCost,
  freeze,
  settleFrozen,
  unfreeze
} from '../../services/billing.js'
import { upstreamFetch } from '../../services/upstream.js'

export const proxyRoutes = new Hono<{ Variables: AuthVars }>()

proxyRoutes.use('*', requireUser)

async function getEnabledModel(modelId: string, capability: AiModel['capability']): Promise<AiModel> {
  const model = await prisma.aiModel.findUnique({ where: { modelId } })
  if (!model || !model.enabled || model.capability !== capability) {
    throw new HttpError(400, `模型不可用：${modelId}`)
  }
  return model
}

proxyRoutes.get('/models', async (c) => {
  try {
    const data = await prisma.aiModel.findMany({
      where: { enabled: true },
      orderBy: [{ sortOrder: 'asc' }, { modelId: 'asc' }]
    })
    return c.json({
      object: 'list',
      data: data.map((m) => ({
        id: m.modelId,
        object: 'model',
        owned_by: 'wanmei',
        capability: m.capability,
        label: m.label,
        unitPrice: m.unitPrice,
        unitType: m.unitType
      }))
    })
  } catch (err) {
    return jsonError(c, err)
  }
})

proxyRoutes.post('/chat/completions', async (c) => {
  try {
    const body = (await c.req.json()) as {
      model?: string
      messages?: unknown
      temperature?: number
      stream?: boolean
    }
    if (body.stream) throw new HttpError(400, '暂不支持 stream')
    if (!body.model) throw new HttpError(400, '缺少 model')
    const model = await getEnabledModel(body.model, 'chat')
    const cost = estimateCost(model, { tokens: 1500 })
    await ensureBalance(c.get('user').id, cost)

    const job = await prisma.usageJob.create({
      data: {
        userId: c.get('user').id,
        capability: 'chat',
        modelId: model.modelId,
        status: 'running',
        costEstimated: cost,
        requestMeta: JSON.stringify({ temperature: body.temperature })
      }
    })

    try {
      const up = await upstreamFetch(model.upstreamProvider, '/chat/completions', {
        method: 'POST',
        body: {
          model: model.upstreamModel,
          messages: body.messages,
          temperature: body.temperature ?? 0.7,
          stream: false
        }
      })
      const json = up.json as {
        usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number }
      }
      const tokens =
        json.usage?.total_tokens ||
        (json.usage?.prompt_tokens || 0) + (json.usage?.completion_tokens || 0) ||
        1500
      const finalCost = estimateCost(model, { tokens })
      await consume(c.get('user').id, finalCost, job.id, { tokens })
      await prisma.usageJob.update({
        where: { id: job.id },
        data: {
          status: 'succeeded',
          costFinal: finalCost,
          resultMeta: JSON.stringify({ usage: json.usage }),
          finishedAt: new Date()
        }
      })
      return c.json(up.json)
    } catch (err) {
      await prisma.usageJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : String(err),
          finishedAt: new Date()
        }
      })
      throw err
    }
  } catch (err) {
    return jsonError(c, err)
  }
})

proxyRoutes.post('/images/generations', async (c) => {
  try {
    const body = (await c.req.json()) as {
      model?: string
      prompt?: string
      n?: number
      size?: string
      response_format?: string
    }
    if (!body.model || !body.prompt) throw new HttpError(400, '缺少 model 或 prompt')
    const model = await getEnabledModel(body.model, 'image')
    const n = body.n ?? 1
    const cost = estimateCost(model, { images: n })
    await ensureBalance(c.get('user').id, cost)

    const job = await prisma.usageJob.create({
      data: {
        userId: c.get('user').id,
        capability: 'image',
        modelId: model.modelId,
        status: 'running',
        costEstimated: cost,
        requestMeta: JSON.stringify({ n, size: body.size })
      }
    })

    try {
      const up = await upstreamFetch(model.upstreamProvider, '/images/generations', {
        method: 'POST',
        body: {
          model: model.upstreamModel,
          prompt: body.prompt,
          n,
          size: body.size || '1024x1024',
          response_format: body.response_format || 'b64_json'
        }
      })
      await consume(c.get('user').id, cost, job.id, { images: n })
      await prisma.usageJob.update({
        where: { id: job.id },
        data: { status: 'succeeded', costFinal: cost, finishedAt: new Date() }
      })
      return c.json(up.json)
    } catch (err) {
      await prisma.usageJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : String(err),
          finishedAt: new Date()
        }
      })
      throw err
    }
  } catch (err) {
    return jsonError(c, err)
  }
})

proxyRoutes.post('/audio/speech', async (c) => {
  try {
    const body = (await c.req.json()) as {
      model?: string
      input?: string
      voice?: string
      speed?: number
      response_format?: string
    }
    if (!body.model || !body.input) throw new HttpError(400, '缺少 model 或 input')
    const model = await getEnabledModel(body.model, 'audio')
    const cost = estimateCost(model, { requests: 1 })
    await ensureBalance(c.get('user').id, cost)

    const job = await prisma.usageJob.create({
      data: {
        userId: c.get('user').id,
        capability: 'audio',
        modelId: model.modelId,
        status: 'running',
        costEstimated: cost,
        requestMeta: JSON.stringify({ voice: body.voice })
      }
    })

    try {
      const up = await upstreamFetch(model.upstreamProvider, '/audio/speech', {
        method: 'POST',
        body: {
          model: model.upstreamModel,
          input: body.input,
          voice: body.voice || 'alloy',
          speed: body.speed ?? 1,
          response_format: body.response_format || 'mp3'
        },
        expectBinary: true
      })
      await consume(c.get('user').id, cost, job.id)
      await prisma.usageJob.update({
        where: { id: job.id },
        data: { status: 'succeeded', costFinal: cost, finishedAt: new Date() }
      })
      return new Response(new Uint8Array(up.bytes || Buffer.alloc(0)), {
        status: 200,
        headers: { 'Content-Type': up.contentType || 'audio/mpeg' }
      })
    } catch (err) {
      await prisma.usageJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : String(err),
          finishedAt: new Date()
        }
      })
      throw err
    }
  } catch (err) {
    return jsonError(c, err)
  }
})

/** 异步视频：创建任务并预扣 */
proxyRoutes.post('/videos/generations', async (c) => {
  try {
    const body = (await c.req.json()) as {
      model?: string
      prompt?: string
      durationSec?: number
      aspectRatio?: string
      imageBase64?: string
    }
    if (!body.model || !body.prompt) throw new HttpError(400, '缺少 model 或 prompt')
    const model = await getEnabledModel(body.model, 'video')
    const seconds = body.durationSec ?? 5
    const cost = estimateCost(model, { seconds })
    await ensureBalance(c.get('user').id, cost)

    const job = await prisma.usageJob.create({
      data: {
        userId: c.get('user').id,
        capability: 'video',
        modelId: model.modelId,
        status: 'queued',
        costEstimated: cost,
        frozenAmount: cost,
        requestMeta: JSON.stringify({
          prompt: body.prompt,
          durationSec: seconds,
          aspectRatio: body.aspectRatio,
          hasImage: Boolean(body.imageBase64)
        })
      }
    })

    await freeze(c.get('user').id, cost, job.id, { seconds })

    // 上游提交：优先 OpenAI 兼容；否则用 mock 完成路径（无 Key 时开发可测）
    let upstreamJobId = `local-${job.id}`
    try {
      if (model.upstreamProvider === 'dashscope') {
        const up = await upstreamFetch(model.upstreamProvider, '/services/aigc/video-generation/video-synthesis', {
          method: 'POST',
          body: {
            model: model.upstreamModel,
            input: { prompt: body.prompt },
            parameters: { duration: seconds }
          },
          headers: { 'X-DashScope-Async': 'enable' }
        })
        const tid =
          (up.json as { output?: { task_id?: string } })?.output?.task_id ||
          (up.json as { task_id?: string })?.task_id
        if (tid) upstreamJobId = tid
      } else if (model.upstreamProvider === 'kling') {
        const slug = String(model.upstreamModel || 'kling-2.6')
        const path = body.imageBase64 ? `/image-to-video/${slug}` : `/text-to-video/${slug}`
        const up = await upstreamFetch(model.upstreamProvider, path, {
          method: 'POST',
          body: body.imageBase64
            ? {
                contents: [
                  { type: 'prompt', text: body.prompt },
                  {
                    type: 'first_frame',
                    url: body.imageBase64.startsWith('data:')
                      ? body.imageBase64
                      : `data:image/png;base64,${body.imageBase64}`
                  }
                ],
                settings: { duration: seconds, resolution: '720p' }
              }
            : {
                prompt: body.prompt,
                settings: { duration: seconds, resolution: '720p', aspect_ratio: '16:9' }
              }
        })
        const tid =
          (up.json as { data?: { id?: string; task_id?: string } })?.data?.id ||
          (up.json as { data?: { task_id?: string } })?.data?.task_id
        if (tid) upstreamJobId = tid
      } else {
        // 本地模拟：稍后 poll 时标记成功并给占位 URL
        upstreamJobId = `mock-${job.id}`
      }
    } catch (err) {
      await unfreeze(c.get('user').id, cost, job.id, { reason: 'upstream_create_failed' })
      await prisma.usageJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          frozenAmount: 0,
          errorMessage: err instanceof Error ? err.message : String(err),
          finishedAt: new Date()
        }
      })
      throw err
    }

    await prisma.usageJob.update({
      where: { id: job.id },
      data: { status: 'running', upstreamJobId }
    })

    return c.json({
      id: job.id,
      object: 'video.job',
      status: 'running',
      model: model.modelId
    })
  } catch (err) {
    return jsonError(c, err)
  }
})

proxyRoutes.get('/jobs/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const job = await prisma.usageJob.findUnique({ where: { id } })
    if (!job || job.userId !== c.get('user').id) throw new HttpError(404, '任务不存在')

    if (job.status === 'succeeded' || job.status === 'failed' || job.status === 'cancelled') {
      return c.json(formatJob(job))
    }

    const model = job.modelId
      ? await prisma.aiModel.findUnique({ where: { modelId: job.modelId } })
      : null

    // mock 任务：创建 1s 后视为成功
    if (job.upstreamJobId?.startsWith('mock-') || job.upstreamJobId?.startsWith('local-')) {
      const age = Date.now() - job.createdAt.getTime()
      if (age > 800) {
        const finalCost = job.costEstimated
        await settleFrozen(job.userId, job.frozenAmount, finalCost, job.id)
        const url = `${env.publicBaseUrl}/v1/jobs/${job.id}/result.mp4`
        const updated = await prisma.usageJob.update({
          where: { id: job.id },
          data: {
            status: 'succeeded',
            costFinal: finalCost,
            frozenAmount: 0,
            resultMeta: JSON.stringify({ url, mock: true }),
            finishedAt: new Date()
          }
        })
        return c.json(formatJob(updated))
      }
      return c.json(formatJob(job))
    }

    if (model?.upstreamProvider === 'dashscope' && job.upstreamJobId) {
      try {
        const up = await upstreamFetch(
          'dashscope',
          `/tasks/${job.upstreamJobId}`,
          { method: 'GET' }
        )
        const output = (up.json as { output?: { task_status?: string; video_url?: string; results?: Array<{ url?: string }> } })
          ?.output
        const st = (output?.task_status || '').toUpperCase()
        if (st === 'SUCCEEDED' || st === 'SUCCESS') {
          const url = output?.video_url || output?.results?.[0]?.url
          const finalCost = job.costEstimated
          await settleFrozen(job.userId, job.frozenAmount, finalCost, job.id)
          const updated = await prisma.usageJob.update({
            where: { id: job.id },
            data: {
              status: 'succeeded',
              costFinal: finalCost,
              frozenAmount: 0,
              resultMeta: JSON.stringify({ url }),
              finishedAt: new Date()
            }
          })
          return c.json(formatJob(updated))
        }
        if (st === 'FAILED' || st === 'CANCELED') {
          await unfreeze(job.userId, job.frozenAmount, job.id, { reason: 'upstream_failed' })
          const updated = await prisma.usageJob.update({
            where: { id: job.id },
            data: {
              status: 'failed',
              frozenAmount: 0,
              errorMessage: '上游任务失败',
              finishedAt: new Date()
            }
          })
          return c.json(formatJob(updated))
        }
      } catch (err) {
        // 继续返回 running
        void err
      }
    }

    return c.json(formatJob(job))
  } catch (err) {
    return jsonError(c, err)
  }
})

/** mock 视频结果占位 */
proxyRoutes.get('/jobs/:id/result.mp4', async (c) => {
  const id = c.req.param('id')
  const job = await prisma.usageJob.findUnique({ where: { id } })
  if (!job || job.status !== 'succeeded') throw new HttpError(404, '无结果')
  // 最小假 mp4 头
  const bytes = Buffer.from('ftypisomwanmei-mock-video')
  return new Response(bytes, { headers: { 'Content-Type': 'video/mp4' } })
})

function formatJob(job: {
  id: string
  status: string
  modelId: string | null
  errorMessage: string | null
  resultMeta: unknown
  costFinal: number | null
  costEstimated: number
}) {
  let meta: { url?: string } = {}
  if (typeof job.resultMeta === 'string') {
    try {
      meta = JSON.parse(job.resultMeta) as { url?: string }
    } catch {
      meta = {}
    }
  } else if (job.resultMeta && typeof job.resultMeta === 'object') {
    meta = job.resultMeta as { url?: string }
  }
  return {
    id: job.id,
    object: 'video.job',
    status: job.status,
    model: job.modelId,
    error: job.errorMessage,
    result: meta.url ? { url: meta.url } : undefined,
    cost: job.costFinal ?? job.costEstimated
  }
}
