import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
  unlinkSync
} from 'fs'
import { createHash } from 'crypto'
import { join } from 'path'
import { pipeline } from 'stream/promises'
import http from 'http'
import https from 'https'
import type { IncomingMessage } from 'http'
import type { LamaModelStatus } from '../../../shared/types'
import { getModelsRootDir } from '../models-path'

/** Carve / LaMa-ONNX fp32，固定 512×512，约 208MB */
export const LAMA_MODEL_FILE = 'lama_fp32.onnx'
export const LAMA_EXPECTED_BYTES = 208_044_816
export const LAMA_INPUT_SIZE = 512
/** Hugging Face 公布的 SHA-256（小写） */
export const LAMA_SHA256 = '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6'

/** 国内优先镜像，官方源作回退（勿用 Electron net.fetch 下大文件，易损坏） */
export const LAMA_MODEL_URLS = [
  'https://hf-mirror.com/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx?download=true',
  'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx?download=true'
] as const

/** @deprecated 请用 LAMA_MODEL_URLS */
export const LAMA_MODEL_URL = LAMA_MODEL_URLS[0]

export function getLamaModelDir(): string {
  // 与软件同目录 models/lama（非 AppData）
  const dir = join(getModelsRootDir(), 'lama')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function getLamaModelPath(): string {
  return join(getLamaModelDir(), LAMA_MODEL_FILE)
}

export async function hashFileSha256(filePath: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(filePath), hash)
  return hash.digest('hex')
}

export async function isLamaModelValid(filePath = getLamaModelPath()): Promise<boolean> {
  if (!existsSync(filePath)) return false
  const size = statSync(filePath).size
  // 允许 ±1MB 浮动；最终以 SHA256 为准
  if (size < LAMA_EXPECTED_BYTES - 1_000_000) return false
  try {
    const digest = await hashFileSha256(filePath)
    return digest.toLowerCase() === LAMA_SHA256
  } catch {
    return false
  }
}

export function getLamaModelStatus(): LamaModelStatus {
  const path = getLamaModelPath()
  const exists = existsSync(path)
  const sizeBytes = exists ? statSync(path).size : 0
  // 同步快速判断：存在且体积合理即显示「可能就绪」；加载前仍会校验
  const ready = exists && sizeBytes > LAMA_EXPECTED_BYTES - 1_000_000
  return {
    ready,
    path,
    sizeBytes,
    expectedBytes: LAMA_EXPECTED_BYTES
  }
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
    const detail = [err.message, cause].filter(Boolean).join(' — ')
    return detail || '网络错误'
  }
  return String(err)
}

function requestOnce(url: string, signal?: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http
    const req = lib.get(
      url,
      {
        headers: {
          'User-Agent': 'wanmei-lama-downloader/1.0',
          Accept: '*/*'
        }
      },
      (res) => resolve(res)
    )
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
  signal?: AbortSignal,
  maxRedirects = 8
): Promise<IncomingMessage> {
  let current = url
  for (let i = 0; i <= maxRedirects; i++) {
    const res = await requestOnce(current, signal)
    const code = res.statusCode || 0
    if (code >= 300 && code < 400 && res.headers.location) {
      res.resume()
      current = new URL(res.headers.location, current).href
      continue
    }
    if (code >= 200 && code < 300) return res
    res.resume()
    throw new Error(`HTTP ${code}`)
  }
  throw new Error('重定向过多')
}

async function downloadFromUrl(
  url: string,
  tmp: string,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal
): Promise<void> {
  unlinkIfExists(tmp)
  const res = await followRedirects(url, signal)
  const total = Number(res.headers['content-length'] || LAMA_EXPECTED_BYTES)
  let received = 0
  const hash = createHash('sha256')
  const out = createWriteStream(tmp)

  await new Promise<void>((resolve, reject) => {
    res.on('data', (chunk: Buffer) => {
      received += chunk.length
      hash.update(chunk)
      const pct = Math.min(99, Math.round((received / total) * 100))
      onProgress?.(pct, `下载 LaMa 模型 ${pct}%…`)
    })
    res.on('error', reject)
    out.on('error', reject)
    res.pipe(out)
    out.on('finish', () => resolve())
    if (signal) {
      const onAbort = (): void => {
        res.destroy()
        out.destroy()
        reject(new Error('任务已取消'))
      }
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
      out.on('close', () => signal.removeEventListener('abort', onAbort))
    }
  })

  if (signal?.aborted) {
    unlinkIfExists(tmp)
    throw new Error('任务已取消')
  }

  const digest = hash.digest('hex').toLowerCase()
  if (digest !== LAMA_SHA256) {
    unlinkIfExists(tmp)
    throw new Error(`SHA256 校验失败（got ${digest.slice(0, 12)}…）`)
  }

  const size = existsSync(tmp) ? statSync(tmp).size : 0
  if (size < LAMA_EXPECTED_BYTES - 1_000_000) {
    unlinkIfExists(tmp)
    throw new Error(`文件过小（${size} bytes）`)
  }
}

export async function downloadLamaModel(
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
  options?: { force?: boolean }
): Promise<LamaModelStatus> {
  const path = getLamaModelPath()

  if (!options?.force && (await isLamaModelValid(path))) {
    onProgress?.(100, '模型已就绪')
    return getLamaModelStatus()
  }

  if (options?.force || existsSync(path)) {
    // 损坏或不匹配时强制重下
    if (options?.force || !(await isLamaModelValid(path))) {
      unlinkIfExists(path)
    } else if (!options?.force) {
      onProgress?.(100, '模型已就绪')
      return getLamaModelStatus()
    }
  }

  const tmp = `${path}.download`
  const errors: string[] = []

  for (let i = 0; i < LAMA_MODEL_URLS.length; i++) {
    const url = LAMA_MODEL_URLS[i]!
    const host = (() => {
      try {
        return new URL(url).host
      } catch {
        return url
      }
    })()
    onProgress?.(1, `从 ${host} 下载 LaMa 模型（约 208MB，校验 SHA256）…`)
    try {
      await downloadFromUrl(url, tmp, onProgress, signal)
      renameSync(tmp, path)
      onProgress?.(100, '模型下载完成（校验通过）')
      return getLamaModelStatus()
    } catch (err) {
      unlinkIfExists(tmp)
      if (signal?.aborted) throw new Error('任务已取消')
      const msg = formatFetchError(err)
      errors.push(`${host}: ${msg}`)
      if (i < LAMA_MODEL_URLS.length - 1) {
        onProgress?.(1, `${host} 失败，尝试备用源…`)
      }
    }
  }

  throw new Error(
    `下载 LaMa 模型失败。已尝试：${errors.join(' | ')}。可手动下载后放到：${getLamaModelDir()}（SHA256=${LAMA_SHA256}）`
  )
}

/** 加载前校验；损坏则删除并抛错，提示重新下载 */
export async function assertLamaModelReady(): Promise<string> {
  const path = getLamaModelPath()
  if (!(await isLamaModelValid(path))) {
    unlinkIfExists(path)
    throw new Error(
      'LaMa 模型缺失或已损坏（SHA256 不匹配）。请在去水印页重新下载模型后再试。'
    )
  }
  return path
}

function unlinkIfExists(p: string): void {
  if (!existsSync(p)) return
  try {
    unlinkSync(p)
  } catch {
    // ignore
  }
}
