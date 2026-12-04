import { writeFileSync } from 'fs'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiImageGenerateRequest, AiImageGenerateResult } from '../../../shared/types'
import { resolveRoute } from './ai-router'
import { runAiJob, sleep } from './ai-job-runner'
import { fetchBinary } from './http'
import { buildAiOutputPath, resolveAiOutputDir } from './paths'
import { AiError } from './types'

export async function generateImages(
  event: IpcMainInvokeEvent | null,
  req: AiImageGenerateRequest
): Promise<AiImageGenerateResult> {
  return runAiJob({
    event,
    tool: '/ai/image',
    label: 'AI 图片生成',
    providerId: req.providerId,
    input: { ...req },
    work: async ({ jobId, signal, update }) => {
      update({ percent: 5, message: '提交图片生成…' })
      const route = resolveRoute(req.providerId, 'image', signal)
      if (!route.provider.generateImage) {
        throw new AiError('该厂商不支持图片生成', 'UNSUPPORTED')
      }

      const handle = await route.provider.generateImage(req, route.ctx)
      const dir = resolveAiOutputDir(req.outputDir)
      const outputPaths: string[] = []

      if ('images' in handle) {
        update({ percent: 70, message: '保存图片…' })
        for (const img of handle.images) {
          const path = buildAiOutputPath(dir, 'ai_image', img.ext)
          writeFileSync(path, img.bytes)
          outputPaths.push(path)
        }
      } else {
        let remote = handle
        let tries = 0
        while (remote.status === 'queued' || remote.status === 'running') {
          if (signal.aborted) throw new Error('任务已取消')
          update({
            percent: Math.min(85, 15 + tries * 5),
            message: remote.message || '等待图片任务…'
          })
          await sleep(2000, signal)
          if (!route.provider.pollImage) {
            throw new AiError('该厂商缺少图片任务轮询', 'UNSUPPORTED')
          }
          remote = await route.provider.pollImage(remote.remoteJobId, route.ctx)
          tries++
          if (tries > 90) throw new AiError('图片生成超时', 'TIMEOUT')
        }
        if (remote.status === 'failed') {
          throw new AiError(remote.error || '图片生成失败', 'PROVIDER')
        }
        const urls = remote.resultUrls || (remote.resultUrl ? [remote.resultUrl] : [])
        if (remote.resultBase64?.length) {
          for (const b64 of remote.resultBase64) {
            const path = buildAiOutputPath(dir, 'ai_image', 'png')
            writeFileSync(path, Buffer.from(b64, 'base64'))
            outputPaths.push(path)
          }
        } else {
          for (const url of urls) {
            const bytes = await fetchBinary(url, { signal })
            const path = buildAiOutputPath(dir, 'ai_image', 'png')
            writeFileSync(path, bytes)
            outputPaths.push(path)
          }
        }
      }

      if (!outputPaths.length) throw new AiError('未生成任何图片', 'EMPTY_RESPONSE')
      return { outputPaths, jobId, outputPath: outputPaths[0] }
    }
  })
}
