import { writeFileSync } from 'fs'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiVideoGenerateRequest, AiVideoGenerateResult } from '../../../shared/types'
import { resolveRoute } from './ai-router'
import { runAiJob, sleep } from './ai-job-runner'
import { fetchBinary } from './http'
import { buildAiOutputPath, resolveAiOutputDir } from './paths'
import { AiError } from './types'

export async function generateVideo(
  event: IpcMainInvokeEvent | null,
  req: AiVideoGenerateRequest
): Promise<AiVideoGenerateResult> {
  return runAiJob({
    event,
    tool: '/ai/video',
    label: 'AI 视频生成',
    providerId: req.providerId,
    input: { ...req },
    work: async ({ jobId, signal, update }) => {
      update({ percent: 5, message: '提交视频生成…' })
      const route = resolveRoute(req.providerId, 'video', signal)
      if (!route.provider.generateVideo) {
        throw new AiError('该厂商不支持视频生成', 'UNSUPPORTED')
      }

      let remote = await route.provider.generateVideo(req, route.ctx)
      let tries = 0
      while (remote.status === 'queued' || remote.status === 'running') {
        if (signal.aborted) throw new Error('任务已取消')
        update({
          percent: Math.min(90, 10 + tries * 3),
          message: remote.message || '视频生成中，请耐心等待…'
        })
        await sleep(3000, signal)
        if (!route.provider.pollVideo) {
          throw new AiError('该厂商缺少视频任务轮询', 'UNSUPPORTED')
        }
        remote = await route.provider.pollVideo(remote.remoteJobId, route.ctx)
        tries++
        if (tries > 120) throw new AiError('视频生成超时', 'TIMEOUT')
      }
      if (remote.status === 'failed') {
        throw new AiError(remote.error || '视频生成失败', 'PROVIDER')
      }
      const url = remote.resultUrl || remote.resultUrls?.[0]
      if (!url) throw new AiError('视频成功但无下载地址', 'EMPTY_RESPONSE')

      update({ percent: 92, message: '下载成片…' })
      const bytes = await fetchBinary(url, { signal, timeoutMs: 300_000 })
      const dir = resolveAiOutputDir(req.outputDir)
      const outputPath = buildAiOutputPath(dir, 'ai_video', 'mp4')
      writeFileSync(outputPath, bytes)
      return { outputPath, jobId }
    }
  })
}
