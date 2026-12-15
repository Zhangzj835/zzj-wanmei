import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { app } from 'electron'
import type {
  AiConversation,
  AiConversationCreateRequest,
  AiConversationMessage,
  AiConversationModule,
  AiConversationSummary
} from '../../../shared/types'

const MAX_CONVERSATIONS = 200

function storePath(): string {
  return join(app.getPath('userData'), 'wanmei-ai-conversations.json')
}

function readAll(): AiConversation[] {
  try {
    const path = storePath()
    if (!existsSync(path)) return []
    const raw = JSON.parse(readFileSync(path, 'utf8')) as AiConversation[]
    if (!Array.isArray(raw)) return []
    return raw.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
  } catch {
    return []
  }
}

function writeAll(list: AiConversation[]): void {
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(storePath(), JSON.stringify(list, null, 2), 'utf8')
}

function toSummary(c: AiConversation): AiConversationSummary {
  const lastUser = [...c.messages].reverse().find((m) => m.role === 'user')
  return {
    id: c.id,
    module: c.module,
    title: c.title,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
    preview: lastUser?.content?.slice(0, 80)
  }
}

export function listConversations(module?: AiConversationModule): AiConversationSummary[] {
  return readAll()
    .filter((c) => (module ? c.module === module : true))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(toSummary)
}

export function getConversation(id: string): AiConversation | null {
  return readAll().find((c) => c.id === id) ?? null
}

export function createConversation(req: AiConversationCreateRequest): AiConversation {
  const now = Date.now()
  const title = (req.title || '').trim() || defaultTitle(req.module)
  const conversation: AiConversation = {
    id: randomUUID(),
    module: req.module,
    title,
    createdAt: now,
    updatedAt: now,
    providerId: req.providerId,
    model: req.model,
    settings: req.settings,
    messages: []
  }
  const list = [conversation, ...readAll()].slice(0, MAX_CONVERSATIONS)
  writeAll(list)
  return conversation
}

export function renameConversation(id: string, title: string): AiConversation | null {
  const list = readAll()
  const idx = list.findIndex((c) => c.id === id)
  if (idx < 0) return null
  const next = {
    ...list[idx],
    title: title.trim() || list[idx].title,
    updatedAt: Date.now()
  }
  list[idx] = next
  writeAll(list)
  return next
}

export function updateConversationMeta(
  id: string,
  patch: Partial<Pick<AiConversation, 'providerId' | 'model' | 'settings' | 'title'>>
): AiConversation | null {
  const list = readAll()
  const idx = list.findIndex((c) => c.id === id)
  if (idx < 0) return null
  const next: AiConversation = {
    ...list[idx],
    ...patch,
    updatedAt: Date.now()
  }
  list[idx] = next
  writeAll(list)
  return next
}

export function deleteConversation(id: string): boolean {
  const list = readAll()
  const next = list.filter((c) => c.id !== id)
  if (next.length === list.length) return false
  writeAll(next)
  return true
}

export function appendMessages(
  id: string,
  messages: AiConversationMessage[],
  patch?: Partial<Pick<AiConversation, 'providerId' | 'model' | 'settings' | 'title'>>
): AiConversation | null {
  const list = readAll()
  const idx = list.findIndex((c) => c.id === id)
  if (idx < 0) return null
  const prev = list[idx]
  const next: AiConversation = {
    ...prev,
    ...patch,
    messages: [...prev.messages, ...messages],
    updatedAt: Date.now()
  }
  list[idx] = next
  writeAll(list)
  return next
}

export function replaceLastAssistantMessage(
  id: string,
  message: AiConversationMessage
): AiConversation | null {
  const list = readAll()
  const idx = list.findIndex((c) => c.id === id)
  if (idx < 0) return null
  const prev = list[idx]
  const messages = [...prev.messages]
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      messages[i] = message
      break
    }
  }
  const next: AiConversation = {
    ...prev,
    messages,
    updatedAt: Date.now()
  }
  list[idx] = next
  writeAll(list)
  return next
}

function defaultTitle(module: AiConversationModule): string {
  const stamp = new Date().toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
  const label =
    module === 'script'
      ? '视频脚本'
      : module === 'script_image'
        ? '图片脚本'
        : module === 'script_audio'
          ? '音频脚本'
          : module === 'chat'
            ? '日常对话'
            : module === 'image'
              ? '图片会话'
              : module === 'video'
                ? '视频会话'
                : '配音会话'
  return `${label} ${stamp}`
}

export function createMessage(
  partial: Omit<AiConversationMessage, 'id' | 'createdAt'> & {
    id?: string
    createdAt?: number
  }
): AiConversationMessage {
  return {
    id: partial.id || randomUUID(),
    createdAt: partial.createdAt || Date.now(),
    role: partial.role,
    content: partial.content,
    attachments: partial.attachments,
    generation: partial.generation,
    jobId: partial.jobId,
    error: partial.error
  }
}
