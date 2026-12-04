import { writeFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiAudioGenerateRequest, AiAudioGenerateResult } from '../../../shared/types'
import { resolveRoute } from './ai-router'
import { runAiJob, sleep } from './ai-job-runner'
import { fetchBinary } from './http'
import { buildAiOutputPath, ensureDir, resolveAiOutputDir } from './paths'
import { AiError } from './types'

export async function generateAudio(
  event: IpcMainInvokeEvent | null,
  req: AiAudioGenerateRequest
): Promise<AiAudioGenerateResult> {
  const preview = Boolean(req.preview)
  const { preview: _preview, ...historyInput } = req
  return runAiJob({
    event,
    tool: '/ai/audio',
    label: preview ? 'AI 音色试听' : 'AI 音频生成',
    providerId: req.providerId,
    input: { ...historyInput, preview },
    persistHistory: !preview,
    work: async ({ jobId, signal, update }) => {
      update({ percent: 10, message: preview ? '试听合成中…' : '合成语音…' })
      const route = resolveRoute(req.providerId, 'audio', signal)
      if (!route.provider.generateAudio) {
        throw new AiError('该厂商不支持语音合成', 'UNSUPPORTED')
      }

      const handle = await route.provider.generateAudio(req, route.ctx)
      const dir = preview
        ? (() => {
            const d = join(app.getPath('temp'), 'wanmei-voice-preview')
            ensureDir(d)
            return d
          })()
        : resolveAiOutputDir(req.outputDir)
      let outputPath: string

      if ('bytes' in handle) {
        outputPath = buildAiOutputPath(dir, 'ai_audio', handle.ext)
        writeFileSync(outputPath, handle.bytes)
      } else {
        let remote = handle
        let tries = 0
        while (remote.status === 'queued' || remote.status === 'running') {
          if (signal.aborted) throw new Error('任务已取消')
          update({
            percent: Math.min(85, 20 + tries * 8),
            message: remote.message || '等待语音任务…'
          })
          await sleep(1500, signal)
          if (!route.provider.pollAudio) {
            throw new AiError('该厂商缺少语音任务轮询', 'UNSUPPORTED')
          }
          remote = await route.provider.pollAudio(remote.remoteJobId, route.ctx)
          tries++
          if (tries > 60) throw new AiError('语音合成超时', 'TIMEOUT')
        }
        if (remote.status === 'failed') {
          throw new AiError(remote.error || '语音合成失败', 'PROVIDER')
        }
        const url = remote.resultUrl || remote.resultUrls?.[0]
        if (!url) throw new AiError('语音成功但无下载地址', 'EMPTY_RESPONSE')
        const bytes = await fetchBinary(url, { signal })
        const ext = req.format || 'mp3'
        outputPath = buildAiOutputPath(dir, 'ai_audio', ext)
        writeFileSync(outputPath, bytes)
      }

      update({ percent: 95, message: '已保存' })
      return { outputPath, jobId }
    }
  })
}
