import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startMockProviderServer, type MockServer } from './__tests__/mock-provider-server'
import { createOpenAiCompatibleProvider } from './providers/openai-compatible'

describe('openai-compatible provider', () => {
  let mock: MockServer

  beforeAll(async () => {
    mock = await startMockProviderServer()
  })

  afterAll(async () => {
    await mock.close()
  })

  it('chats and returns text', async () => {
    const provider = createOpenAiCompatibleProvider({
      id: 'openai',
      label: 'OpenAI',
      defaultBaseUrl: mock.baseUrl,
      chatModel: 'mock',
      capabilities: ['chat']
    })
    const result = await provider.chat!(
      {
        providerId: 'openai',
        model: 'mock',
        messages: [{ role: 'user', content: 'hi' }]
      },
      { apiKey: 'test', baseUrl: mock.baseUrl }
    )
    expect(result.text).toContain('测试脚本')
  })

  it('generates image b64', async () => {
    const provider = createOpenAiCompatibleProvider({
      id: 'openai',
      label: 'OpenAI',
      defaultBaseUrl: mock.baseUrl,
      chatModel: 'mock',
      imageModel: 'dall-e',
      capabilities: ['chat', 'image']
    })
    const result = await provider.generateImage!(
      {
        providerId: 'openai',
        model: 'dall-e',
        prompt: 'cat'
      },
      { apiKey: 'test', baseUrl: mock.baseUrl }
    )
    expect('images' in result).toBe(true)
    if ('images' in result) {
      expect(result.images[0].bytes.length).toBeGreaterThan(10)
    }
  })

  it('generates audio bytes', async () => {
    const provider = createOpenAiCompatibleProvider({
      id: 'openai',
      label: 'OpenAI',
      defaultBaseUrl: mock.baseUrl,
      chatModel: 'mock',
      ttsModel: 'tts-1',
      capabilities: ['chat', 'audio']
    })
    const result = await provider.generateAudio!(
      {
        providerId: 'openai',
        model: 'tts-1',
        text: '你好'
      },
      { apiKey: 'test', baseUrl: mock.baseUrl }
    )
    expect('bytes' in result).toBe(true)
    if ('bytes' in result) {
      expect(result.ext).toBe('mp3')
    }
  })

  it('prefixes SiliconFlow voice with model id', async () => {
    let body: Record<string, unknown> | null = null
    const { createServer } = await import('http')
    const server = createServer((req, res) => {
      if (req.url?.includes('/audio/speech') && req.method === 'POST') {
        const chunks: Buffer[] = []
        req.on('data', (c) => chunks.push(c))
        req.on('end', () => {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
          res.writeHead(200, { 'Content-Type': 'audio/mpeg' })
          res.end(Buffer.from('ID3sf'))
        })
        return
      }
      res.writeHead(404)
      res.end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    const baseUrl = `http://127.0.0.1:${port}/v1`
    try {
      const provider = createOpenAiCompatibleProvider({
        id: 'siliconflow',
        label: 'SiliconFlow',
        defaultBaseUrl: baseUrl,
        chatModel: 'mock',
        ttsModel: 'FunAudioLLM/CosyVoice2-0.5B',
        capabilities: ['audio']
      })
      await provider.generateAudio!(
        {
          providerId: 'siliconflow',
          model: 'FunAudioLLM/CosyVoice2-0.5B',
          text: 'hi',
          voice: 'alex'
        },
        { apiKey: 'test', baseUrl }
      )
      expect(body?.voice).toBe('FunAudioLLM/CosyVoice2-0.5B:alex')
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      )
    }
  })
})
