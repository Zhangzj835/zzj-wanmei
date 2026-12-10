import { writeFileSync } from 'fs'
import type {
  AiScriptGenerateRequest,
  AiScriptGenerateResult,
  AiScriptTemplate
} from '../../../shared/types'
import type { IpcMainInvokeEvent } from 'electron'
import { resolveRoute } from './ai-router'
import { runAiJob } from './ai-job-runner'
import { buildAiOutputPath, resolveAiOutputDir } from './paths'
import { AiError } from './types'

const TEMPLATE_PROMPTS: Record<AiScriptTemplate, string> = {
  outline: `你是短视频策划编辑。根据用户选题输出 Markdown 大纲，包含：标题备选、受众、核心卖点、结构（开头钩子/中段要点/结尾CTA）。`,
  shotlist: `你是分镜编剧。输出 Markdown 分镜表，每镜包含：镜号、画面描述、台词/旁白、大致时长（秒）、素材建议。`,
  voiceover: `你是口播撰稿人。输出可直接朗读的口播稿 Markdown，分段清晰、口语化，标注预估时长。`,
  full: `你是短视频全案编剧。输出完整 Markdown，依次包含：标题、大纲、分镜表、口播稿、BGM/字幕建议。`
}

export function getScriptSystemPrompt(template: AiScriptTemplate): string {
  return TEMPLATE_PROMPTS[template] || TEMPLATE_PROMPTS.full
}

export async function generateScript(
  event: IpcMainInvokeEvent | null,
  req: AiScriptGenerateRequest,
  saveToDisk = true
): Promise<AiScriptGenerateResult> {
  return runAiJob({
    event,
    tool: '/ai/script',
    label: 'AI 脚本编写',
    providerId: req.providerId,
    input: { ...req },
    work: async ({ signal, update }) => {
      update({ percent: 10, message: '正在生成脚本…' })
      const route = resolveRoute(req.providerId, 'chat', signal)
      if (!route.provider.chat) {
        throw new AiError('该厂商不支持对话能力', 'UNSUPPORTED')
      }
      const userParts = [
        `选题：${req.topic}`,
        req.durationSec ? `目标时长：约 ${req.durationSec} 秒` : '',
        req.style ? `风格：${req.style}` : '',
        req.extra ? `补充要求：${req.extra}` : ''
      ].filter(Boolean)

      const result = await route.provider.chat(
        {
          providerId: req.providerId,
          model: req.model,
          messages: [
            { role: 'system', content: TEMPLATE_PROMPTS[req.template] },
            { role: 'user', content: userParts.join('\n') }
          ]
        },
        route.ctx
      )

      update({ percent: 80, message: '整理输出…' })
      const markdown = `# ${req.topic}\n\n${result.text.trim()}\n`
      let outputPath: string | undefined
      if (saveToDisk) {
        const dir = resolveAiOutputDir()
        outputPath = buildAiOutputPath(dir, 'ai_script', 'md')
        writeFileSync(outputPath, markdown, 'utf8')
      }
      return {
        markdown,
        outputPath,
        model: result.model,
        providerId: result.providerId
      }
    }
  }).then(({ jobId: _jobId, ...rest }) => rest)
}
