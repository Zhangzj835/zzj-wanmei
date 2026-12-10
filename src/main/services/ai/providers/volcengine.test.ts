import { createServer } from 'http'
import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  clampVideoDuration,
  mapImageSize,
  maxVideoDurationForModel,
  volcengineProvider
} from './volcengine'

describe('mapImageSize', () => {
  it('maps common UI sizes to Ark values', () => {
    expect(mapImageSize('1024x1024')).toBe('2K')
    expect(mapImageSize('1024*1024')).toBe('2K')
    expect(mapImageSize('1k')).toBe('1K')
    expect(mapImageSize('1.5k')).toBe('1.5K')
    expect(mapImageSize('2k')).toBe('2K')
    expect(mapImageSize('4k')).toBe('4K')
    expect(mapImageSize('1792x1024')).toBe('1792x1024')
    expect(mapImageSize('2560x1440')).toBe('2560x1440')
    expect(mapImageSize(undefined)).toBe('2K')
  })
})

describe('Seedance duration limits', () => {
  it('allows 30s for Seedance 2.5 and 15s otherwise', () => {
    expect(maxVideoDurationForModel('doubao-seedance-2-5-260628')).toBe(30)
    expect(maxVideoDurationForModel('doubao-seedance-2-5-flash-261115')).toBe(30)
    expect(maxVideoDurationForModel('doubao-seedance-2-0-mini-260615')).toBe(15)
    expect(clampVideoDuration(28, 'doubao-seedance-2-5-260628')).toBe(28)
    expect(clampVideoDuration(28, 'doubao-seedance-2-0-mini-260615')).toBe(15)
  })

  it('lists mini and 2.5 in video catalog with params', () => {
    const video = volcengineProvider.modelCatalog?.video || []
    const ids = video.map((m) => m.id)
    expect(ids).toContain('doubao-seedance-2-0-mini-260615')
    expect(ids).toContain('doubao-seedance-2-5-260628')
    const pro25 = video.find((m) => m.id === 'doubao-seedance-2-5-260628')
    expect(pro25?.params?.resolutions).toContain('4k')
    expect(pro25?.params?.inputModes).toContain('omni')
    expect(pro25?.params?.durationSec.max).toBe(30)
    const flash = video.find((m) => m.id === 'doubao-seedance-2-5-flash-261115')
    expect(flash?.params?.resolutions).toEqual(['480p', '720p'])
    const legacy = video.find((m) => m.id === 'doubao-seedance-1-5-pro-251215')
    expect(legacy?.params?.inputModes).toEqual(['text', 'first_frame'])
    expect(legacy?.params?.resolutions).toBeUndefined()
  })
})

describe('volcengine provider', () => {
  let baseUrl = ''
  let close: () => Promise<void>
  let videoPolls = 0
  let lastChatBody: Record<string, unknown> | null = null
  let lastImageBody: Record<string, unknown> | null = null
  let lastVideoBody: Record<string, unknown> | null = null

  beforeAll(async () => {
    const server = createServer((req, res) => {
      const url = req.url || '/'
      const method = req.method || 'GET'
      const send = (status: number, body: unknown): void => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(body))
      }

      if (url === '/models' && method === 'GET') {
        send(200, { data: [{ id: 'doubao-seed-1-6-251015' }] })
        return
      }

      if (url === '/chat/completions' && method === 'POST') {
        const chunks: Buffer[] = []
        req.on('data', (c) => chunks.push(c))
        req.on('end', () => {
          lastChatBody = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
            string,
            unknown
          >
          send(200, {
            model: 'doubao-seed-1-6-251015',
            choices: [{ message: { content: '# 火山脚本\n\n口播' } }]
          })
        })
        return
      }

      if (url === '/images/generations' && method === 'POST') {
        const chunks: Buffer[] = []
        req.on('data', (c) => chunks.push(c))
        req.on('end', () => {
          lastImageBody = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
            string,
            unknown
          >
          const png = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
            'base64'
          )
          send(200, { data: [{ b64_json: png.toString('base64') }] })
        })
        return
      }

      if (url === '/contents/generations/tasks' && method === 'POST') {
        const chunks: Buffer[] = []
        req.on('data', (c) => chunks.push(c))
        req.on('end', () => {
          lastVideoBody = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
            string,
            unknown
          >
          send(200, { id: 'cgt-test-1' })
        })
        return
      }

      if (url === '/contents/generations/tasks/cgt-test-1' && method === 'GET') {
        videoPolls++
        if (videoPolls < 2) {
          send(200, { id: 'cgt-test-1', status: 'running' })
          return
        }
        const addr = server.address()
        const port = typeof addr === 'object' && addr ? addr.port : 0
        send(200, {
          id: 'cgt-test-1',
          status: 'succeeded',
          content: { video_url: `http://127.0.0.1:${port}/file.mp4` }
        })
        return
      }

      if (url === '/file.mp4') {
        res.writeHead(200, { 'Content-Type': 'video/mp4' })
        res.end(Buffer.from('ftypisommock'))
        return
      }

      send(404, { message: `no mock for ${method} ${url}` })
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    baseUrl = `http://127.0.0.1:${port}`
    close = () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
      })
  })

  afterAll(async () => {
    await close()
  })

  it('pings models endpoint', async () => {
    await expect(
      volcengineProvider.ping!({ apiKey: 'ark-test', baseUrl })
    ).resolves.toBeUndefined()
  })

  it('chats with thinking disabled', async () => {
    const result = await volcengineProvider.chat!(
      {
        providerId: 'volcengine',
        model: 'doubao-seed-1-6-251015',
        messages: [{ role: 'user', content: '写脚本' }]
      },
      { apiKey: 'ark-test', baseUrl }
    )
    expect(result.text).toContain('火山脚本')
    expect(result.providerId).toBe('volcengine')
    expect(lastChatBody?.thinking).toEqual({ type: 'disabled' })
  })

  it('generates image as b64 without watermark', async () => {
    const result = await volcengineProvider.generateImage!(
      {
        providerId: 'volcengine',
        model: 'doubao-seedream-5-5-261028',
        prompt: '一只猫',
        size: '1024x1024'
      },
      { apiKey: 'ark-test', baseUrl }
    )
    expect('images' in result).toBe(true)
    if ('images' in result) {
      expect(result.images[0].bytes.length).toBeGreaterThan(10)
    }
    expect(lastImageBody?.watermark).toBe(false)
    expect(lastImageBody?.size).toBe('2K')
    expect(lastImageBody?.response_format).toBe('b64_json')
  })

  it('creates and polls video until succeeded', async () => {
    videoPolls = 0
    const created = await volcengineProvider.generateVideo!(
      {
        providerId: 'volcengine',
        model: 'doubao-seedance-1-5-pro-251215',
        prompt: '海浪',
        durationSec: 5,
        aspectRatio: '16:9'
      },
      { apiKey: 'ark-test', baseUrl }
    )
    expect(created.remoteJobId).toBe('cgt-test-1')
    expect(created.status).toBe('queued')
    expect(lastVideoBody?.ratio).toBe('16:9')
    expect(lastVideoBody?.duration).toBe(5)

    const running = await volcengineProvider.pollVideo!(created.remoteJobId, {
      apiKey: 'ark-test',
      baseUrl
    })
    expect(running.status).toBe('running')

    const done = await volcengineProvider.pollVideo!(created.remoteJobId, {
      apiKey: 'ark-test',
      baseUrl
    })
    expect(done.status).toBe('succeeded')
    expect(done.resultUrl).toContain('/file.mp4')
  })

  it('embeds local image as data URL for image2video', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wanmei-volc-'))
    const imgPath = join(dir, 'frame.png')
    writeFileSync(
      imgPath,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    )

    await volcengineProvider.generateVideo!(
      {
        providerId: 'volcengine',
        model: 'doubao-seedance-1-5-pro-251215',
        prompt: '动起来',
        imagePath: imgPath
      },
      { apiKey: 'ark-test', baseUrl }
    )

    const content = lastVideoBody?.content as Array<Record<string, unknown>>
    expect(content).toHaveLength(2)
    expect(content[1].type).toBe('image_url')
    expect(content[1].role).toBe('first_frame')
    const imageUrl = content[1].image_url as { url: string }
    expect(imageUrl.url.startsWith('data:image/png;base64,')).toBe(true)
  })

  it('forces adaptive ratio for Seedance 2.5 first_frame and sends resolution', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wanmei-volc-'))
    const imgPath = join(dir, 'frame.png')
    writeFileSync(
      imgPath,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    )

    await volcengineProvider.generateVideo!(
      {
        providerId: 'volcengine',
        model: 'doubao-seedance-2-5-260628',
        prompt: '动起来',
        inputMode: 'first_frame',
        imagePath: imgPath,
        aspectRatio: '16:9',
        resolution: '1080p',
        durationSec: 8
      },
      { apiKey: 'ark-test', baseUrl }
    )

    expect(lastVideoBody?.ratio).toBe('adaptive')
    expect(lastVideoBody?.resolution).toBe('1080p')
    expect(lastVideoBody?.duration).toBe(8)
  })

  it('omni edit requires reference video and locks ratio/duration', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wanmei-volc-'))
    const vidPath = join(dir, 'clip.mp4')
    writeFileSync(vidPath, Buffer.from('ftypisomtiny'))

    await expect(
      volcengineProvider.generateVideo!(
        {
          providerId: 'volcengine',
          model: 'doubao-seedance-2-5-260628',
          prompt: '换成夜晚',
          inputMode: 'omni',
          omniReferenceTaskType: 'edit',
          referenceImagePaths: []
        },
        { apiKey: 'ark-test', baseUrl }
      )
    ).rejects.toThrow(/参考视频/)

    await volcengineProvider.generateVideo!(
      {
        providerId: 'volcengine',
        model: 'doubao-seedance-2-5-260628',
        prompt: '换成夜晚',
        inputMode: 'omni',
        omniReferenceTaskType: 'edit',
        referenceVideoPath: vidPath,
        durationSec: 10,
        aspectRatio: '16:9'
      },
      { apiKey: 'ark-test', baseUrl }
    )

    expect(lastVideoBody?.ratio).toBe('adaptive')
    expect(lastVideoBody?.duration).toBe(-1)
    expect(lastVideoBody?.omni_reference_task_type).toBe('edit')
    const content = lastVideoBody?.content as Array<Record<string, unknown>>
    expect(content.some((c) => c.role === 'reference_video')).toBe(true)
  })
})
