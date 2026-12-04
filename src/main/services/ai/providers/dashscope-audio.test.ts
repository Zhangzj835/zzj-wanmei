import { afterEach, describe, expect, it, vi } from 'vitest'

const fetchJson = vi.fn()
const fetchBinary = vi.fn()

vi.mock('../http', async () => {
  const actual = await vi.importActual<typeof import('../http')>('../http')
  return {
    ...actual,
    fetchJson: (...args: unknown[]) => fetchJson(...args),
    fetchBinary: (...args: unknown[]) => fetchBinary(...args)
  }
})

import { dashscopeProvider } from './dashscope'

describe('dashscope generateAudio', () => {
  afterEach(() => {
    fetchJson.mockReset()
    fetchBinary.mockReset()
  })

  it('uses multimodal-generation for qwen-tts instead of /audio/speech', async () => {
    fetchJson.mockResolvedValue({
      output: { audio: { url: 'https://example.com/a.mp3' } }
    })
    fetchBinary.mockResolvedValue(Buffer.from('audio-bytes'))

    const result = await dashscopeProvider.generateAudio!(
      {
        providerId: 'dashscope',
        model: 'qwen3-tts-flash',
        text: '你好',
        voice: 'Cherry'
      },
      {
        apiKey: 'sk-test',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
      }
    )

    expect(fetchJson).toHaveBeenCalledTimes(1)
    const [url, opts] = fetchJson.mock.calls[0] as [string, { body: Record<string, unknown> }]
    expect(url).toContain('/services/aigc/multimodal-generation/generation')
    expect(url).not.toContain('/audio/speech')
    expect(opts.body).toMatchObject({
      model: 'qwen3-tts-flash',
      input: { text: '你好', voice: 'Cherry', language_type: 'Chinese' }
    })
    expect(result.ext).toBe('mp3')
    expect(result.bytes.toString()).toBe('audio-bytes')
  })

  it('uses SpeechSynthesizer for cosyvoice models', async () => {
    fetchJson.mockResolvedValue({
      output: { audio: { data: Buffer.from('cosy').toString('base64') } }
    })

    const result = await dashscopeProvider.generateAudio!(
      {
        providerId: 'dashscope',
        model: 'cosyvoice-v3-flash',
        text: '试听',
        voice: 'longanyang',
        format: 'mp3'
      },
      {
        apiKey: 'sk-test',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
      }
    )

    const [url, opts] = fetchJson.mock.calls[0] as [string, { body: { input: { voice: string } } }]
    expect(url).toContain('/services/audio/tts/SpeechSynthesizer')
    expect(opts.body.input.voice).toBe('longanyang')
    expect(result.bytes.toString()).toBe('cosy')
  })

  it('maps legacy CosyVoice id to Cherry for qwen3-tts', async () => {
    fetchJson.mockResolvedValue({
      output: { audio: { url: 'https://example.com/a.wav' } }
    })
    fetchBinary.mockResolvedValue(Buffer.from('wav'))

    await dashscopeProvider.generateAudio!(
      {
        providerId: 'dashscope',
        model: 'qwen3-tts-flash',
        text: 'hi',
        voice: 'longxiaochun'
      },
      {
        apiKey: 'sk-test',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
      }
    )

    const [, opts] = fetchJson.mock.calls[0] as [string, { body: { input: { voice: string } } }]
    expect(opts.body.input.voice).toBe('Cherry')
  })
})
