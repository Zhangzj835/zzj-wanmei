import { basename, dirname, extname, join } from 'path'
import { existsSync } from 'fs'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiDewatermarkRequest, AiDewatermarkResult } from '../../../shared/types'
import { runFfmpeg } from '../ffmpeg'
import { runAiJob } from './ai-job-runner'
import { ensureDir } from './paths'

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'])

export function defaultDewatermarkOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_dewatermark${ext}`)
}

export async function removeWatermark(
  event: IpcMainInvokeEvent | null,
  req: AiDewatermarkRequest
): Promise<AiDewatermarkResult> {
  return runAiJob({
    event,
    tool: '/ai/dewatermark',
    label: 'AI 去水印',
    providerId: req.providerId,
    input: { ...req },
    work: async ({ jobId, signal, update }) => {
      if (!existsSync(req.inputPath)) {
        throw new Error('输入文件不存在')
      }
      const { x, y, width, height } = req.region
      if (width < 2 || height < 2) {
        throw new Error('水印区域过小')
      }

      ensureDir(dirname(req.outputPath))
      update({ percent: 15, message: '本地 delogo 处理中…' })

      // preferAiInpaint 预留：当前稳定路径统一走 FFmpeg delogo
      void req.preferAiInpaint

      const isImage = IMAGE_EXTS.has(extname(req.inputPath).toLowerCase())
      const filter = `delogo=x=${Math.round(x)}:y=${Math.round(y)}:w=${Math.round(width)}:h=${Math.round(height)}:show=0`

      if (isImage) {
        await runFfmpeg({
          args: ['-y', '-i', req.inputPath, '-vf', filter, req.outputPath],
          signal
        })
      } else {
        // 视频：整段 delogo（比抽帧重绘更稳、更快）
        update({ percent: 40, message: '视频去水印编码中…' })
        await runFfmpeg({
          args: [
            '-y',
            '-i',
            req.inputPath,
            '-vf',
            filter,
            '-c:a',
            'copy',
            req.outputPath
          ],
          signal
        })
      }

      update({ percent: 95, message: '完成' })
      return {
        outputPath: req.outputPath,
        jobId,
        method: 'delogo' as const
      }
    }
  })
}
