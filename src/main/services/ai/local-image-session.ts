import { ChildProcess, fork } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { app } from 'electron'
import type { LocalImageModelId } from '../../../shared/types'
import { getUserSettings } from '../user-settings'

type WorkerMsg =
  | { type: 'ready' }
  | { type: 'progress'; id?: string; percent?: number; message?: string }
  | { type: 'ok'; id: string }
  | { type: 'error'; id?: string; message: string }

export interface LocalImageGenerateArgs {
  modelId: LocalImageModelId
  modelDir: string
  prompt: string
  negativePrompt?: string
  width: number
  height: number
  steps: number
  guidanceScale: number
  seed: number
  referenceImagePath?: string
  strength?: number
  outputPath: string
  signal?: AbortSignal
  onProgress?: (percent: number, message: string) => void
}

function resolveWorkerScript(): string {
  const candidates = [
    join(__dirname, 'local-image-worker.js'),
    join(__dirname, 'local-image-worker.mjs'),
    join(process.cwd(), 'out', 'main', 'local-image-worker.js')
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  throw new Error(
    `未找到 local-image-worker 脚本。请确认 electron-vite 已构建入口。尝试过：${candidates.join(', ')}`
  )
}

function formatWorkerExit(code: number | null, signal: NodeJS.Signals | null, stderrTail: string): string {
  const parts = [`local-image worker 退出（code=${code}${signal ? `, signal=${signal}` : ''}）`]
  if (code == null) {
    parts.push(
      '进程被系统强制结束，常见原因：内存不足，或 GPU(DirectML) 原生崩溃。请关掉其它占内存程序，或在设置中关闭「优先使用 GPU」后重试。'
    )
  }
  const tail = stderrTail.trim()
  if (tail) {
    const clipped = tail.length > 400 ? `…${tail.slice(-400)}` : tail
    parts.push(`stderr: ${clipped}`)
  }
  return parts.join(' ')
}

export class LocalImageSession {
  private child: ChildProcess | null = null
  private ready = false
  private loadedModelId: LocalImageModelId | null = null
  /** 递增世代号：旧子进程 exit 不得误伤新进程 */
  private spawnEpoch = 0
  private lastStderr = ''
  /** 当前 init Promise 的 reject（shutdown 时要解开，避免挂起） */
  private initReject: ((err: Error) => void) | null = null
  private pending = new Map<
    string,
    {
      resolve: () => void
      reject: (err: Error) => void
      onProgress?: (percent: number, message: string) => void
    }
  >()

  async ensureLoaded(
    modelId: LocalImageModelId,
    modelDir: string,
    signal?: AbortSignal
  ): Promise<void> {
    if (
      this.ready &&
      this.child &&
      !this.child.killed &&
      this.loadedModelId === modelId
    ) {
      return
    }
    await this.spawn(modelId, modelDir, signal)
  }

  private spawn(
    modelId: LocalImageModelId,
    modelDir: string,
    signal?: AbortSignal
  ): Promise<void> {
    this.shutdown()
    const epoch = ++this.spawnEpoch
    const script = resolveWorkerScript()
    const preferGpu = getUserSettings().preferGpu !== false
    const child = fork(script, [], {
      stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
      cwd: process.cwd(),
      env: { ...process.env }
    })
    this.child = child
    this.ready = false
    this.loadedModelId = null
    this.lastStderr = ''

    return new Promise((resolve, reject) => {
      let settled = false
      const onAbort = (): void => {
        cleanup()
        this.shutdown()
        rejectOnce(new Error('任务已取消'))
      }
      if (signal) {
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }

      const cleanup = (): void => {
        signal?.removeEventListener('abort', onAbort)
      }

      const rejectOnce = (err: Error): void => {
        if (settled) return
        settled = true
        if (this.initReject === rejectOnce) this.initReject = null
        cleanup()
        reject(err)
      }

      const resolveOnce = (): void => {
        if (settled) return
        settled = true
        if (this.initReject === rejectOnce) this.initReject = null
        cleanup()
        resolve()
      }

      this.initReject = rejectOnce

      const failActive = (err: Error): void => {
        // 仅当前世代失败时杀进程，避免旧 exit 误杀新 worker
        if (epoch !== this.spawnEpoch || this.child !== child) {
          rejectOnce(err)
          return
        }
        // 先用真实错误 settle，再 shutdown（避免被「session 已关闭」覆盖）
        rejectOnce(err)
        this.shutdown()
      }

      child.stderr?.on('data', (buf: Buffer) => {
        const text = buf.toString('utf8')
        const trimmed = text.trim()
        if (trimmed) console.error('[local-image-worker]', trimmed)
        this.lastStderr = (this.lastStderr + text).slice(-2000)
      })

      child.on('message', (msg: WorkerMsg) => {
        if (epoch !== this.spawnEpoch || this.child !== child) return
        if (msg.type === 'ready') {
          this.ready = true
          this.loadedModelId = modelId
          resolveOnce()
          return
        }
        if (msg.type === 'progress' && msg.id && this.pending.has(msg.id)) {
          this.pending.get(msg.id)!.onProgress?.(msg.percent ?? 0, msg.message || '')
          return
        }
        if (msg.type === 'ok' && msg.id) {
          this.pending.get(msg.id)?.resolve()
          this.pending.delete(msg.id)
          return
        }
        if (msg.type === 'error') {
          const err = new Error(msg.message || '本地生图失败')
          if (msg.id && this.pending.has(msg.id)) {
            this.pending.get(msg.id)!.reject(err)
            this.pending.delete(msg.id)
          } else if (!this.ready) {
            failActive(err)
          }
        }
      })

      child.on('error', (err) => {
        if (epoch !== this.spawnEpoch || this.child !== child) return
        failActive(err instanceof Error ? err : new Error(String(err)))
      })

      child.on('exit', (code, sig) => {
        // 换模型 / shutdown 杀掉的旧进程：忽略，切勿清掉新 child
        if (epoch !== this.spawnEpoch || this.child !== child) return

        const wasReady = this.ready
        this.ready = false
        this.loadedModelId = null
        this.child = null

        const err = new Error(formatWorkerExit(code, sig, this.lastStderr))
        if (!wasReady) {
          rejectOnce(err)
        }
        Array.from(this.pending.values()).forEach((p) => p.reject(err))
        this.pending.clear()
      })

      child.send({ type: 'init', modelId, modelDir, preferGpu })
    })
  }

  async generate(args: LocalImageGenerateArgs): Promise<void> {
    await this.ensureLoaded(args.modelId, args.modelDir, args.signal)
    if (args.signal?.aborted) throw new Error('任务已取消')

    const outDir = join(app.getPath('temp'), 'wanmei-local-image')
    if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })

    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        this.pending.delete(id)
        reject(new Error('任务已取消'))
      }
      if (args.signal) {
        if (args.signal.aborted) {
          onAbort()
          return
        }
        args.signal.addEventListener('abort', onAbort, { once: true })
      }
      this.pending.set(id, {
        resolve: () => {
          args.signal?.removeEventListener('abort', onAbort)
          resolve()
        },
        reject: (err) => {
          args.signal?.removeEventListener('abort', onAbort)
          reject(err)
        },
        onProgress: args.onProgress
      })
      if (!this.child || !this.ready) {
        this.pending.delete(id)
        args.signal?.removeEventListener('abort', onAbort)
        reject(new Error('本地生图 worker 未就绪'))
        return
      }
      this.child.send({
        type: 'generate',
        id,
        prompt: args.prompt,
        negativePrompt: args.negativePrompt,
        width: args.width,
        height: args.height,
        steps: args.steps,
        guidanceScale: args.guidanceScale,
        seed: args.seed,
        referenceImagePath: args.referenceImagePath,
        strength: args.strength,
        outputPath: args.outputPath
      })
    })
  }

  shutdown(): void {
    const child = this.child
    const rejectInit = this.initReject
    this.initReject = null
    this.ready = false
    this.loadedModelId = null
    if (rejectInit) {
      rejectInit(new Error('local-image session 已关闭'))
    }
    Array.from(this.pending.values()).forEach((p) => {
      p.reject(new Error('local-image session 已关闭'))
    })
    this.pending.clear()
    if (!child) return
    // 先摘掉引用并抬世代，旧进程随后 exit 时不会误伤新 worker
    this.child = null
    this.spawnEpoch++
    try {
      child.send({ type: 'shutdown' })
    } catch {
      // ignore
    }
    try {
      child.kill()
    } catch {
      // ignore
    }
  }
}

let shared: LocalImageSession | null = null

export function getSharedLocalImageSession(): LocalImageSession {
  if (!shared) shared = new LocalImageSession()
  return shared
}
