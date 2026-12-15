import { describe, expect, it } from 'vitest'
import {
  catalogModelId,
  conversationToChatMessages,
  titleFromContent,
  trimChatHistory
} from './conversation-memory'

describe('conversation-memory', () => {
  it('trims to recent turns while keeping system', () => {
    const messages = [
      { role: 'system' as const, content: 'sys' },
      ...Array.from({ length: 40 }, (_, i) => ({
        role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
        content: `m${i}`
      }))
    ]
    const trimmed = trimChatHistory(messages, 3, 10_000)
    expect(trimmed[0]).toEqual({ role: 'system', content: 'sys' })
    expect(trimmed.length).toBeLessThanOrEqual(1 + 6)
    expect(trimmed.at(-1)?.content).toBe('m39')
  })

  it('builds chat messages from conversation markdown', () => {
    const chat = conversationToChatMessages(
      {
        messages: [
          { id: '1', role: 'user', content: '选题A', createdAt: 1 },
          {
            id: '2',
            role: 'assistant',
            content: '摘要',
            createdAt: 2,
            generation: { markdown: '# 全文' }
          }
        ]
      },
      'system-prompt',
      '改口语'
    )
    expect(chat[0].content).toBe('system-prompt')
    expect(chat[1]).toEqual({ role: 'user', content: '选题A' })
    expect(chat[2]).toEqual({ role: 'assistant', content: '# 全文' })
    expect(chat[3]).toEqual({ role: 'user', content: '改口语' })
  })

  it('titleFromContent and catalogModelId', () => {
    expect(
      titleFromContent(
        '很长的标题内容超过四十个字符会被截断处理一下看看效果如何ABCDEFGHIJKLMNOP',
        'x'
      )
    ).toMatch(/…$/)
    expect(catalogModelId('openai:gpt-4o')).toBe('gpt-4o')
    expect(catalogModelId('plain')).toBe('plain')
  })
})
