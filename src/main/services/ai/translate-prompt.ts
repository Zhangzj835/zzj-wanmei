import type {
  AiProviderId,
  AiTranslatePromptRequest,
  AiTranslatePromptResult
} from '../../../shared/types'
import { resolveRoute } from './ai-router'
import { catalogModelId } from './conversation-memory'
import { listModelsForCapabilitySync } from './providers'
import { AiError } from './types'

function pickChatModel(req: AiTranslatePromptRequest): {
  providerId: AiProviderId
  model: string
} {
  if (req.providerId && req.model) {
    return { providerId: req.providerId, model: req.model }
  }
  const chats = listModelsForCapabilitySync('chat')
  // 优先用调用方指定厂商下的 chat；否则第一个可用 chat
  const first = chats[0]
  if (!first) {
    throw new AiError(
      '中译英需要 Chat 模型。请先在设置中配置任意厂商的 API Key（如通义 / DeepSeek / OpenAI）。',
      'NO_API_KEY'
    )
  }
  return { providerId: first.providerId, model: catalogModelId(first.id) }
}

/**
 * 将中文（或中英混写）画面描述转为英文文生图提示词。
 * 已是英文则润色为更适合 SD 的短语，不擅自改题材。
 */
export async function translatePromptToEnglish(
  req: AiTranslatePromptRequest
): Promise<AiTranslatePromptResult> {
  const text = (req.text || '').trim()
  if (!text) throw new AiError('请先输入要翻译的提示词', 'EMPTY')

  const pick = pickChatModel(req)
  const route = resolveRoute(pick.providerId, 'chat')
  if (!route.provider.chat) {
    throw new AiError(`${route.provider.label} 不支持 Chat，无法中译英`, 'UNSUPPORTED')
  }

  const result = await route.provider.chat(
    {
      providerId: pick.providerId,
      model: pick.model,
      temperature: 0.3,
      messages: [
        {
          role: 'system',
          content:
            'You are an expert Stable Diffusion / SDXL prompt engineer. ' +
            'Convert the user\'s description into ONE concise English image-generation prompt. ' +
            'Rules: output ONLY the English prompt, no quotes, no explanation, no Chinese. ' +
            'Keep the same subject and intent. Prefer concrete visual details (subject, style, lighting, composition). ' +
            'If the input is already English, lightly polish it for diffusion models without changing meaning.'
        },
        {
          role: 'user',
          content: text
        }
      ]
    },
    route.ctx
  )

  const out = result.text
    .trim()
    .replace(/^["'「『]+|["'」』]+$/g, '')
    .replace(/^prompt\s*[:：]\s*/i, '')
    .trim()
  if (!out) throw new AiError('中译英结果为空，请重试', 'EMPTY_RESPONSE')

  return {
    text: out,
    providerId: pick.providerId,
    model: pick.model
  }
}
