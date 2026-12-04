import { createServer, type Server } from 'http'

export interface MockServer {
  baseUrl: string
  close: () => Promise<void>
  calls: Array<{ method: string; url: string }>
}

/** 轻量 OpenAI 兼容 + job 轮询 Mock，供契约测试 */
export async function startMockProviderServer(): Promise<MockServer> {
  const calls: MockServer['calls'] = []
  let imagePolls = 0
  let videoPolls = 0

  const server: Server = createServer(async (req, res) => {
    const url = req.url || '/'
    const method = req.method || 'GET'
    calls.push({ method, url })

    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }

    if (url.startsWith('/v1/models') || url === '/models') {
      send(200, { data: [{ id: 'mock-model' }] })
      return
    }

    if (url.includes('/chat/completions') && method === 'POST') {
      send(200, {
        model: 'mock-chat',
        choices: [{ message: { content: '# 测试脚本\n\n口播内容' } }]
      })
      return
    }

    if (url.includes('/images/generations') && method === 'POST') {
      // 1x1 png
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
      send(200, { data: [{ b64_json: png.toString('base64') }] })
      return
    }

    if (url.includes('/audio/speech') && method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' })
      res.end(Buffer.from('ID3mock-audio'))
      return
    }

    if (url.includes('/videos/text2video') && method === 'POST') {
      send(200, { data: { task_id: 'vid-1' } })
      return
    }

    if (url.match(/\/videos\/vid-1/) && method === 'GET') {
      videoPolls++
      if (videoPolls < 2) {
        send(200, { data: { task_status: 'processing' } })
        return
      }
      send(200, {
        data: {
          task_status: 'succeed',
          task_result: { videos: [{ url: `http://127.0.0.1:${addressPort(server)}/file.mp4` }] }
        }
      })
      return
    }

    if (url === '/file.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4' })
      res.end(Buffer.from('ftypisommock'))
      return
    }

    if (url.includes('/async/image') && method === 'POST') {
      send(200, { output: { task_id: 'img-async-1' } })
      return
    }

    if (url.includes('/tasks/img-async-1')) {
      imagePolls++
      if (imagePolls < 2) {
        send(200, { output: { task_status: 'RUNNING' } })
        return
      }
      send(200, {
        output: {
          task_status: 'SUCCEEDED',
          results: [{ url: `http://127.0.0.1:${addressPort(server)}/file.png` }]
        }
      })
      return
    }

    if (url === '/file.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        )
      )
      return
    }

    if (url.includes('/v1/auth/login') && method === 'POST') {
      send(200, {
        accessToken: 'test-token',
        userId: 'u1',
        displayName: '测试用户'
      })
      return
    }

    send(404, { message: `no mock for ${method} ${url}` })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = addressPort(server)
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    calls,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
      })
  }
}

function addressPort(server: Server): number {
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw new Error('no port')
  return addr.port
}
