import { writeFileSync } from 'fs'
import type {
  AiConversationModule,
  AiScriptAudioTemplate,
  AiScriptGenerateRequest,
  AiScriptGenerateResult,
  AiScriptImageTemplate,
  AiScriptTemplate
} from '../../../shared/types'
import type { IpcMainInvokeEvent } from 'electron'
import { resolveRoute } from './ai-router'
import { runAiJob } from './ai-job-runner'
import { buildAiOutputPath, resolveAiOutputDir } from './paths'
import { AiError } from './types'

const VIDEO_TEMPLATE_PROMPTS: Record<AiScriptTemplate, string> = {
  outline: `你是短视频策划编辑。根据用户选题输出 Markdown 大纲，包含：标题备选、受众、核心卖点、结构（开头钩子/中段要点/结尾CTA）。`,
  shotlist: `你是分镜编剧。输出 Markdown 分镜表，每镜包含：镜号、画面描述、台词/旁白、大致时长（秒）、素材建议。`,
  voiceover: `你是口播撰稿人。输出可直接朗读的口播稿 Markdown，分段清晰、口语化，标注预估时长。`,
  full: `你是短视频全案编剧。输出完整 Markdown，依次包含：标题、大纲、分镜表、口播稿、BGM/字幕建议。`
}

const IMAGE_TEMPLATE_PROMPTS: Record<AiScriptImageTemplate, string> = {
  prompt: `你是文生图提示词工程师。根据用户选题输出可直接用于文生图的提示词 Markdown：含主提示词（中英可双语）、负面提示词建议、构图/光影/风格关键词；不要写无关解释。`,
  caption: `你是图文配文撰稿人。根据用户选题输出社交平台配文 Markdown：含短标题、正文配文、话题标签建议；语气自然，适合配图发布。`,
  series: `你是系列图文策划。根据用户选题输出一组（建议 3～6 张）系列图文案 Markdown：每张含画面提示词要点与对应配文，整体叙事连贯。`
}

const AUDIO_TEMPLATE_PROMPTS: Record<AiScriptAudioTemplate, string> = {
  podcast: `你是播客编剧。根据用户选题输出 Markdown 播客大纲：期目标题、开场钩子、分章节要点、过渡语、结尾 CTA；可标注大致时长。`,
  radio: `你是电台撰稿人。输出可直接播报的电台稿 Markdown：开场、正文分段、口播提示、收尾；口语化、节奏清晰。`,
  tts: `你是 TTS 口播撰稿人。输出可直接送语音合成的分段口播稿 Markdown：每段短句清晰、无舞台指示括号（除非用户要求），可标注预估时长。`
}

const CHAT_SYSTEM_PROMPT = `你是万媒助手，擅长清晰、务实的中文对话。直接回答用户问题，需要时可给出分点或简短示例；不要编造无法核实的事实。`

/** @deprecated 使用 getCopySystemPrompt；保留兼容旧调用 */
export function getScriptSystemPrompt(template: AiScriptTemplate): string {
  return VIDEO_TEMPLATE_PROMPTS[template] || VIDEO_TEMPLATE_PROMPTS.full
}

export function isCopyConversationModule(
  module: AiConversationModule
): module is 'script' | 'script_image' | 'script_audio' | 'chat' {
  return (
    module === 'script' ||
    module === 'script_image' ||
    module === 'script_audio' ||
    module === 'chat'
  )
}

export function getCopySystemPrompt(
  module: AiConversationModule,
  template?: string
): string {
  if (module === 'chat') return CHAT_SYSTEM_PROMPT
  if (module === 'script_image') {
    const t = (template || 'prompt') as AiScriptImageTemplate
    return IMAGE_TEMPLATE_PROMPTS[t] || IMAGE_TEMPLATE_PROMPTS.prompt
  }
  if (module === 'script_audio') {
    const t = (template || 'tts') as AiScriptAudioTemplate
    return AUDIO_TEMPLATE_PROMPTS[t] || AUDIO_TEMPLATE_PROMPTS.tts
  }
  const t = (template || 'full') as AiScriptTemplate
  return VIDEO_TEMPLATE_PROMPTS[t] || VIDEO_TEMPLATE_PROMPTS.full
}

export function copyJobMeta(module: AiConversationModule): {
  tool: string
  label: string
  filePrefix: string
} {
  switch (module) {
    case 'script_image':
      return { tool: '/ai/script-image', label: 'AI 图片脚本', filePrefix: 'ai_script_image' }
    case 'script_audio':
      return { tool: '/ai/script-audio', label: 'AI 音频脚本', filePrefix: 'ai_script_audio' }
    case 'chat':
      return { tool: '/ai/chat', label: 'AI 日常对话', filePrefix: 'ai_chat' }
    default:
      return { tool: '/ai/script', label: 'AI 脚本会话', filePrefix: 'ai_script' }
  }
}

export function asVideoScriptTemplate(value: unknown): AiScriptTemplate {
  if (value === 'outline' || value === 'shotlist' || value === 'voiceover' || value === 'full') {
    return value
  }
  return 'full'
}

export function asImageScriptTemplate(value: unknown): AiScriptImageTemplate {
  if (value === 'prompt' || value === 'caption' || value === 'series') return value
  return 'prompt'
}

export function asAudioScriptTemplate(value: unknown): AiScriptAudioTemplate {
  if (value === 'podcast' || value === 'radio' || value === 'tts') return value
  return 'tts'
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
            { role: 'system', content: VIDEO_TEMPLATE_PROMPTS[req.template] },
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
