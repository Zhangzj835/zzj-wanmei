import { ChildProcess, fork } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { assertLamaModelReady } from './lama-model'

type WorkerMsg =
  | { type: 'ready' }
  | { type: 'ok'; id: string }
  | { type: 'error'; id?: string; message: string }

function resolveWorkerScript(): string {
  // electron-vite：开发 out/main/lama-worker.js；打包同目录
  const candidates = [
    join(__dirname, 'lama-worker.js'),
    join(__dirname, 'lama-worker.mjs'),
    join(process.cwd(), 'out', 'main', 'lama-worker.js')
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  throw new Error(
    `未找到 lama-worker 脚本。请确认 electron-vite 已构建 lama-worker 入口。尝试过：${candidates.join(', ')}`
  )
}

export class LamaSession {
  private child: ChildProcess | null = null
  private ready = false
  private pending = new Map<
    string,
    { resolve: () => void; reject: (err: Error) => void }
  >()
  async start(signal?: AbortSignal): Promise<void> {
    if (this.ready && this.child && !this.child.killed) return
    const modelPath = await assertLamaModelReady()
    await this.spawn(modelPath, signal)
  }

  private spawn(modelPath: string, signal?: AbortSignal): Promise<void> {
    this.shutdown()
    const script = resolveWorkerScript()
    const child = fork(script, [], {
      stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
      // 保证能解析到项目 / 安装包内的 node_modules（含原生 .node）
      cwd: process.cwd(),
      env: { ...process.env }
    })
    this.child = child
    this.ready = false

    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        this.shutdown()
        reject(new Error('任务已取消'))
      }
      if (signal) {
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }

      const fail = (err: Error): void => {
        signal?.removeEventListener('abort', onAbort)
        this.shutdown()
        reject(err)
      }

      child.on('message', (msg: WorkerMsg) => {
        if (msg.type === 'ready') {
          this.ready = true
          signal?.removeEventListener('abort', onAbort)
          resolve()
          return
        }
        if (msg.type === 'ok' && msg.id) {
          this.pending.get(msg.id)?.resolve()
          this.pending.delete(msg.id)
          return
        }
        if (msg.type === 'error') {
          const err = new Error(msg.message || 'LaMa 推理失败')
          if (msg.id && this.pending.has(msg.id)) {
            this.pending.get(msg.id)!.reject(err)
            this.pending.delete(msg.id)
          } else if (!this.ready) {
            fail(err)
          }
        }
      })

      child.on('error', (err) => fail(err instanceof Error ? err : new Error(String(err))))
      child.on('exit', (code) => {
        if (!this.ready) {
          fail(new Error(`LaMa worker 退出（code=${code}）`))
        }
        Array.from(this.pending.values()).forEach((p) => {
          p.reject(new Error('LaMa worker 已退出'))
        })
        this.pending.clear()
        this.ready = false
        this.child = null
      })

      child.send({ type: 'init', modelPath })
    })
  }

  async inpaint(
    imagePath: string,
    maskPath: string,
    outputPath: string,
    signal?: AbortSignal
  ): Promise<void> {
    if (!this.child || !this.ready) {
      await this.start(signal)
    }
    if (signal?.aborted) throw new Error('任务已取消')
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        this.pending.delete(id)
        reject(new Error('任务已取消'))
      }
      if (signal) {
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }
      this.pending.set(id, {
        resolve: () => {
          signal?.removeEventListener('abort', onAbort)
          resolve()
        },
        reject: (err) => {
          signal?.removeEventListener('abort', onAbort)
          reject(err)
        }
      })
      this.child!.send({ type: 'inpaint', id, imagePath, maskPath, outputPath })
    })
  }

  shutdown(): void {
    if (!this.child) return
    try {
      this.child.send({ type: 'shutdown' })
    } catch {
      // ignore
    }
    try {
      this.child.kill()
    } catch {
      // ignore
    }
    this.child = null
    this.ready = false
    Array.from(this.pending.values()).forEach((p) => {
      p.reject(new Error('LaMa session 已关闭'))
    })
    this.pending.clear()
  }
}

/** 单例：连续任务复用已加载的 session */
let shared: LamaSession | null = null

export function getSharedLamaSession(): LamaSession {
  if (!shared) shared = new LamaSession()
  return shared
}

