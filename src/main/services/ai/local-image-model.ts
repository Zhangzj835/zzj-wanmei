import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync
} from 'fs'
import { join } from 'path'
import http from 'http'
import https from 'https'
import type { IncomingMessage } from 'http'
import type {
  LocalImageCatalogStatus,
  LocalImageModelId,
  LocalImageModelStatus
} from '../../../shared/types'
import { getModelsRootDir } from '../models-path'

export type { LocalImageModelId }

export interface LocalImageFileSpec {
  /** 相对模型目录的路径 */
  path: string
  /** 就绪判定最小字节（略小于真实体积） */
  minBytes: number
}

export interface LocalImageModelSpec {
  id: LocalImageModelId
  label: string
  description: string
  supportsImg2Img: boolean
  expectedBytes: number
  /** HF 仓库路径 owner/name */
  files: Array<LocalImageFileSpec & { repo: string }>
}

/** 公开 ONNX 模型清单（国内优先镜像在下载时拼接） */
export const LOCAL_IMAGE_MODELS: LocalImageModelSpec[] = [
  {
    id: 'realistic-vision-v6',
    label: 'Realistic Vision V6',
    description: '真实人像 / 摄影风旗舰（SD1.5），约 4.3GB，质量远优于 Turbo',
    supportsImg2Img: true,
    expectedBytes: 4_300_000_000,
    files: [
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'text_encoder/model.onnx',
        minBytes: 200_000_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'unet/model.onnx',
        minBytes: 500_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'unet/model.onnx_data',
        minBytes: 3_000_000_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'vae_decoder/model.onnx',
        minBytes: 50_000_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'vae_encoder/model.onnx',
        minBytes: 50_000_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'tokenizer/vocab.json',
        minBytes: 500_000
      },
      {
        repo: 'Heliosoph/realistic-vision-cfg-onnx',
        path: 'tokenizer/merges.txt',
        minBytes: 200_000
      }
    ]
  },
  {
    id: 'epicrealism',
    label: 'epiCRealism',
    description: '写实场景 / 风光建筑旗舰（SD1.5），约 4.3GB；环境与光影优于人像向模型',
    supportsImg2Img: true,
    expectedBytes: 4_270_000_000,
    files: [
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'text_encoder/model.onnx',
        minBytes: 200_000_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'unet/model.onnx',
        minBytes: 500_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'unet/model.onnx_data',
        minBytes: 3_000_000_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'vae_decoder/model.onnx',
        minBytes: 50_000_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'vae_encoder/model.onnx',
        minBytes: 50_000_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'tokenizer/vocab.json',
        minBytes: 500_000
      },
      {
        repo: 'Heliosoph/epicrealism-cfg-onnx',
        path: 'tokenizer/merges.txt',
        minBytes: 200_000
      }
    ]
  },
  {
    id: 'sd-turbo',
    label: 'SD-Turbo',
    description: '本地快速草稿，约 2.3GB，512×512（画质一般，不适合精美人像）',
    supportsImg2Img: false,
    expectedBytes: 2_470_000_000,
    files: [
      {
        repo: 'schmuell/sd-turbo-ort-web',
        path: 'text_encoder/model.onnx',
        minBytes: 200_000_000
      },
      {
        repo: 'schmuell/sd-turbo-ort-web',
        path: 'unet/model.onnx',
        minBytes: 1_000_000_000
      },
      {
        repo: 'schmuell/sd-turbo-ort-web',
        path: 'vae_decoder/model.onnx',
        minBytes: 50_000_000
      },
      {
        repo: 'schmuell/sd-turbo-ort-web',
        path: 'tokenizer/vocab.json',
        minBytes: 500_000
      },
      {
        repo: 'schmuell/sd-turbo-ort-web',
        path: 'tokenizer/merges.txt',
        minBytes: 200_000
      }
    ]
  },
  {
    id: 'sd-1.5-fp16',
    label: 'SD 1.5 FP16',
    description: '本地文生图 / 图生图，约 2.1GB',
    supportsImg2Img: true,
    expectedBytes: 2_200_000_000,
    files: [
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'text_encoder/model.onnx',
        minBytes: 100_000_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'unet/model.onnx',
        minBytes: 500_000
      },
      // ONNX external data（与 model.onnx 同目录）
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'unet/weights.pb',
        minBytes: 1_000_000_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'vae_decoder/model.onnx',
        minBytes: 20_000_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'vae_encoder/model.onnx',
        minBytes: 20_000_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'tokenizer/vocab.json',
        minBytes: 500_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'tokenizer/merges.txt',
        minBytes: 200_000
      },
      {
        repo: 'nmkd/stable-diffusion-1.5-onnx-fp16',
        path: 'scheduler/scheduler_config.json',
        minBytes: 100
      }
    ]
  }
]

/** 国内镜像优先；大文件偶发 502，下载侧会重试 + 断点续传 */
const HF_MIRRORS = [
  'https://hf-mirror.com',
  'https://huggingface.co'
] as const

const CONNECT_TIMEOUT_MS = 30_000
const RETRIES_PER_URL = 4

export function getLocalImageRootDir(): string {
  // 与软件同目录 models/local-image（非 AppData），便于装到非 C 盘
  const dir = join(getModelsRootDir(), 'local-image')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function getLocalImageModelDir(modelId: LocalImageModelId): string {
  const dir = join(getLocalImageRootDir(), modelId)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function getLocalImageModelSpec(modelId: LocalImageModelId): LocalImageModelSpec {
  const spec = LOCAL_IMAGE_MODELS.find((m) => m.id === modelId)
  if (!spec) throw new Error(`未知本地生图模型：${modelId}`)
  return spec
}

/** tokenizer 落盘路径 */
export function resolveTokenizerPaths(modelDir: string): {
  vocabPath: string
  mergesPath: string
} {
  return {
    vocabPath: join(modelDir, 'tokenizer', 'vocab.json'),
    mergesPath: join(modelDir, 'tokenizer', 'merges.txt')
  }
}

function dirSizeBytes(dir: string): number {
  if (!existsSync(dir)) return 0
  let total = 0
  const walk = (p: string): void => {
    const st = statSync(p)
    if (st.isFile()) {
      total += st.size
      return
    }
    if (st.isDirectory()) {
      for (const name of readdirSync(p)) walk(join(p, name))
    }
  }
  walk(dir)
  return total
}

export function isLocalImageModelReady(modelId: LocalImageModelId): boolean {
  const spec = getLocalImageModelSpec(modelId)
  const dir = getLocalImageModelDir(modelId)
  for (const f of spec.files) {
    const full = join(dir, f.path)
    if (!existsSync(full)) return false
    if (statSync(full).size < f.minBytes) return false
  }
  return true
}

export function getLocalImageModelStatus(modelId: LocalImageModelId): LocalImageModelStatus {
  const spec = getLocalImageModelSpec(modelId)
  const path = getLocalImageModelDir(modelId)
  const sizeBytes = dirSizeBytes(path)
  return {
    id: modelId,
    label: spec.label,
    ready: isLocalImageModelReady(modelId),
    path,
    sizeBytes,
    expectedBytes: spec.expectedBytes,
    supportsImg2Img: spec.supportsImg2Img,
    description: spec.description
  }
}

export function getLocalImageCatalogStatus(): LocalImageCatalogStatus {
  return {
    models: LOCAL_IMAGE_MODELS.map((m) => getLocalImageModelStatus(m.id))
  }
}

export async function assertLocalImageModelReady(modelId: LocalImageModelId): Promise<string> {
  if (!isLocalImageModelReady(modelId)) {
    throw new Error(
      `本地模型「${modelId}」未下载或不完整。请在文生图页下载后再试。目录：${getLocalImageModelDir(modelId)}`
    )
  }
  return getLocalImageModelDir(modelId)
}

function formatFetchError(err: unknown): string {
  if (err instanceof Error) {
    const withCause = err as Error & { cause?: unknown }
    const cause =
      withCause.cause instanceof Error
        ? withCause.cause.message
        : typeof withCause.cause === 'string'
          ? withCause.cause
          : ''
    return [err.message, cause].filter(Boolean).join(' — ') || '网络错误'
  }
  return String(err)
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('任务已取消'))
      return
    }
    const t = setTimeout(resolve, ms)
    if (!signal) return
    const onAbort = (): void => {
      clearTimeout(t)
      reject(new Error('任务已取消'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function isRetryableHttp(code: number): boolean {
  return code === 408 || code === 425 || code === 429 || code === 500 || code === 502 || code === 503 || code === 504
}

function requestOnce(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http
    const req = lib.get(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) WanmeiLocalImage/1.0',
          Accept: '*/*',
          ...headers
        },
        timeout: CONNECT_TIMEOUT_MS
      },
      (res) => {
        // 响应头已到，取消连接超时，大文件传输不再受 connect timeout 限制
        req.setTimeout(0)
        resolve(res)
      }
    )
    req.on('timeout', () => {
      req.destroy()
      reject(new Error(`连接超时（${CONNECT_TIMEOUT_MS / 1000}s）`))
    })
    req.on('error', reject)
    if (signal) {
      if (signal.aborted) {
        req.destroy()
        reject(new Error('任务已取消'))
        return
      }
      const onAbort = (): void => {
        req.destroy()
        reject(new Error('任务已取消'))
      }
      signal.addEventListener('abort', onAbort, { once: true })
      req.on('close', () => signal.removeEventListener('abort', onAbort))
    }
  })
}

async function followRedirects(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
  maxRedirects = 12
): Promise<IncomingMessage> {
  let current = url
  for (let i = 0; i <= maxRedirects; i++) {
    const res = await requestOnce(current, headers, signal)
    const code = res.statusCode || 0
    if (code >= 300 && code < 400 && res.headers.location) {
      res.resume()
      current = new URL(res.headers.location, current).href
      continue
    }
    if (code >= 200 && code < 300) return res
    res.resume()
    const err = new Error(`HTTP ${code}`) as Error & { statusCode?: number }
    err.statusCode = code
    throw err
  }
  throw new Error('重定向过多')
}

function unlinkIfExists(p: string): void {
  if (!existsSync(p)) return
  try {
    unlinkSync(p)
  } catch {
    // ignore
  }
}

/**
 * 支持 Range 断点续传；传输中断可保留 .download 临时文件下次接着下。
 */
async function downloadFileOnce(
  url: string,
  dest: string,
  minBytes: number,
  onProgress?: (filePercent: number, receivedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const dir = join(dest, '..')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const tmp = `${dest}.download`

  let startAt = existsSync(tmp) ? statSync(tmp).size : 0
  // 损坏过小残留：直接重来
  if (startAt > 0 && startAt < 1024) {
    unlinkIfExists(tmp)
    startAt = 0
  }

  const rangeHeaders: Record<string, string> = {}
  if (startAt > 0) rangeHeaders.Range = `bytes=${startAt}-`

  const res = await followRedirects(url, rangeHeaders, signal)
  const code = res.statusCode || 0

  // 服务器不支持 Range，返回 200：从头写
  if (startAt > 0 && code === 200) {
    unlinkIfExists(tmp)
    startAt = 0
  }
  if (startAt > 0 && code !== 206 && code !== 200) {
    res.resume()
    throw new Error(`断点续传失败 HTTP ${code}`)
  }

  const contentLength = Number(res.headers['content-length'] || 0)
  const total =
    code === 206 && contentLength > 0
      ? startAt + contentLength
      : contentLength > 0
        ? contentLength
        : 0

  let received = startAt
  const out = createWriteStream(tmp, { flags: startAt > 0 ? 'a' : 'w' })

  await new Promise<void>((resolve, reject) => {
    const fail = (err: unknown): void => {
      res.destroy()
      out.destroy()
      reject(err instanceof Error ? err : new Error(String(err)))
    }
    res.on('data', (chunk: Buffer) => {
      received += chunk.length
      if (total > 0) {
        onProgress?.(Math.min(99, Math.round((received / total) * 100)), received, total)
      } else {
        onProgress?.(Math.min(99, Math.round(received / (50 * 1024 * 1024))), received, 0)
      }
    })
    res.on('error', fail)
    out.on('error', fail)
    res.pipe(out)
    out.on('finish', () => resolve())
    if (signal) {
      const onAbort = (): void => fail(new Error('任务已取消'))
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
      out.on('close', () => signal.removeEventListener('abort', onAbort))
    }
  })

  if (signal?.aborted) throw new Error('任务已取消')

  const size = existsSync(tmp) ? statSync(tmp).size : 0
  if (size < minBytes) {
    throw new Error(`文件过小（${size} bytes，期望 ≥ ${minBytes}），可重试续传`)
  }
  renameSync(tmp, dest)
}

async function downloadFileWithRetries(
  urls: string[],
  dest: string,
  minBytes: number,
  onProgress?: (filePercent: number, message: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const errors: string[] = []
  for (const url of urls) {
    const host = (() => {
      try {
        return new URL(url).host
      } catch {
        return url
      }
    })()
    for (let attempt = 1; attempt <= RETRIES_PER_URL; attempt++) {
      if (signal?.aborted) throw new Error('任务已取消')
      try {
        onProgress?.(
          0,
          attempt > 1
            ? `${host} 重试 ${attempt}/${RETRIES_PER_URL}（断点续传）…`
            : `连接 ${host}…`
        )
        await downloadFileOnce(
          url,
          dest,
          minBytes,
          (pct, received, total) => {
            const sizeHint =
              total > 0
                ? `${(received / 1e9).toFixed(2)}/${(total / 1e9).toFixed(2)} GB`
                : `${(received / 1e9).toFixed(2)} GB`
            onProgress?.(pct, `${host} ${pct}% · ${sizeHint}`)
          },
          signal
        )
        return
      } catch (err) {
        if (signal?.aborted) throw new Error('任务已取消')
        const msg = formatFetchError(err)
        const status =
          err instanceof Error && 'statusCode' in err
            ? Number((err as Error & { statusCode?: number }).statusCode)
            : 0
        errors.push(`${host}#${attempt}: ${msg}`)
        const retryable =
          isRetryableHttp(status) ||
          /超时|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket|网络|EAI_AGAIN|ENOTFOUND|aborted|EPIPE/i.test(
            msg
          )
        if (!retryable || attempt >= RETRIES_PER_URL) break
        const wait = Math.min(15_000, 1500 * attempt * attempt)
        onProgress?.(0, `${host} 失败（${msg}），${Math.round(wait / 1000)}s 后重试…`)
        await sleep(wait, signal)
      }
    }
  }
  throw new Error(errors.join(' | '))
}

function buildUrls(repo: string, filePath: string): string[] {
  // 两种 resolve 形式：带/不带 download=true，镜像偶发只通其一
  const urls: string[] = []
  for (const base of HF_MIRRORS) {
    urls.push(`${base}/${repo}/resolve/main/${filePath}?download=true`)
    urls.push(`${base}/${repo}/resolve/main/${filePath}`)
  }
  return urls
}

export async function downloadLocalImageModel(
  modelId: LocalImageModelId,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
  options?: { force?: boolean }
): Promise<LocalImageModelStatus> {
  const spec = getLocalImageModelSpec(modelId)
  const dir = getLocalImageModelDir(modelId)

  if (!options?.force && isLocalImageModelReady(modelId)) {
    onProgress?.(100, '模型已就绪')
    return getLocalImageModelStatus(modelId)
  }

  if (options?.force) {
    // 清空后重下
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore
    }
    mkdirSync(dir, { recursive: true })
  }

  const totalFiles = spec.files.length
  for (let i = 0; i < totalFiles; i++) {
    if (signal?.aborted) throw new Error('任务已取消')
    const f = spec.files[i]!
    const localRel = f.path
    const dest = join(dir, localRel)

    if (!options?.force && existsSync(dest) && statSync(dest).size >= f.minBytes) {
      const base = Math.round(((i + 1) / totalFiles) * 100)
      onProgress?.(base, `跳过已存在：${localRel}`)
      continue
    }
    // 不完整成品删掉，保留 .download 临时文件做断点续传
    if (existsSync(dest) && statSync(dest).size < f.minBytes) {
      unlinkIfExists(dest)
    }

    const urls = buildUrls(f.repo, f.path)
    const basePct = Math.round((i / totalFiles) * 100)
    onProgress?.(basePct, `下载 ${localRel}（${i + 1}/${totalFiles}）…`)
    try {
      await downloadFileWithRetries(
        urls,
        dest,
        f.minBytes,
        (filePct, message) => {
          const overall = Math.round(((i + filePct / 100) / totalFiles) * 100)
          onProgress?.(Math.min(99, overall), `下载 ${localRel} · ${message}`)
        },
        signal
      )
    } catch (err) {
      if (signal?.aborted) throw new Error('任务已取消')
      const detail = formatFetchError(err)
      throw new Error(
        `下载 ${localRel} 失败（已自动重试与断点续传）。${detail}。可稍后再次点击下载继续；或手动放到：${dir}`
      )
    }
  }

  if (!isLocalImageModelReady(modelId)) {
    throw new Error(`模型文件不完整，请重新下载。目录：${dir}`)
  }
  onProgress?.(100, '模型下载完成')
  return getLocalImageModelStatus(modelId)
}
