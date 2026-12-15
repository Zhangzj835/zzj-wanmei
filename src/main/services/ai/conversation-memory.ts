import type { AiChatMessage, AiConversation, AiConversationMessage } from '../../../shared/types'

export const MAX_HISTORY_TURNS = 12
export const MAX_HISTORY_CHARS = 24_000

/** 保留 system + 最近若干轮，并按字符上限从尾部截断 */
export function trimChatHistory(
  messages: AiChatMessage[],
  maxTurns = MAX_HISTORY_TURNS,
  maxChars = MAX_HISTORY_CHARS
): AiChatMessage[] {
  const system = messages.filter((m) => m.role === 'system')
  const rest = messages.filter((m) => m.role !== 'system')
  const kept: AiChatMessage[] = []
  let chars = 0
  for (let i = rest.length - 1; i >= 0; i--) {
    const m = rest[i]
    const len = m.content.length
    if (kept.length / 2 >= maxTurns || chars + len > maxChars) break
    kept.unshift(m)
    chars += len
  }
  return [...system, ...kept]
}

export function conversationToChatMessages(
  conversation: Pick<AiConversation, 'messages'>,
  systemPrompt: string,
  extraUser?: string
): AiChatMessage[] {
  const out: AiChatMessage[] = [{ role: 'system', content: systemPrompt }]
  for (const m of conversation.messages) {
    if (m.role === 'system') continue
    if (m.role === 'user') {
      out.push({ role: 'user', content: m.content })
      continue
    }
    if (m.role === 'assistant') {
      const text = assistantText(m)
      if (text.trim()) out.push({ role: 'assistant', content: text })
    }
  }
  if (extraUser?.trim()) {
    out.push({ role: 'user', content: extraUser.trim() })
  }
  return trimChatHistory(out)
}

function assistantText(m: AiConversationMessage): string {
  return m.generation?.markdown || m.content
}

export function titleFromContent(content: string, fallback: string): string {
  const line = content.trim().split(/\r?\n/)[0] || fallback
  return line.slice(0, 40) + (line.length > 40 ? '…' : '')
}

export function catalogModelId(optionId: string): string {
  const i = optionId.indexOf(':')
  return i >= 0 ? optionId.slice(i + 1) : optionId
}
