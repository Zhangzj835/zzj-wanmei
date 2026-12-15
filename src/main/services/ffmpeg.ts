import { spawn, ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'

function platformKey(): string {
  const platform = process.platform
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
  if (platform === 'win32') return `win32-${arch}`
  if (platform === 'darwin') return `darwin-${arch}`
  return `linux-${arch}`
}

function binaryName(name: 'ffmpeg' | 'ffprobe'): string {
  return process.platform === 'win32' ? `${name}.exe` : name
}

export function resolveFfmpegDir(): string {
  const key = platformKey()
  if (app.isPackaged) {
    return join(process.resourcesPath, 'ffmpeg')
  }
  // electron-vite 开发态以项目根为 cwd
  return join(process.cwd(), 'resources', 'ffmpeg', key)
}

export function getFfmpegPath(): string {
  return join(resolveFfmpegDir(), binaryName('ffmpeg'))
}

export function getFfprobePath(): string {
  return join(resolveFfmpegDir(), binaryName('ffprobe'))
}

export function assertFfmpegAvailable(): void {
  const ffmpeg = getFfmpegPath()
  const ffprobe = getFfprobePath()
  if (!existsSync(ffmpeg) || !existsSync(ffprobe)) {
    throw new Error(
      `未找到内置 FFmpeg。请先运行 npm run ffmpeg:fetch\n期望路径：${resolveFfmpegDir()}`
    )
  }
}

export interface RunFfmpegOptions {
  args: string[]
  onStderr?: (chunk: string) => void
  signal?: AbortSignal
  /** 子进程工作目录（滤镜引用相对路径时避免 Windows 盘符冒号） */
  cwd?: string
}

export function runFfmpeg(options: RunFfmpegOptions): Promise<void> {
  assertFfmpegAvailable()
  return new Promise((resolve, reject) => {
    const child = spawn(getFfmpegPath(), options.args, {
      windowsHide: true,
      cwd: options.cwd
    }) as ChildProcessWithoutNullStreams

    const onAbort = (): void => {
      child.kill('SIGTERM')
      reject(new Error('任务已取消'))
    }
    if (options.signal) {
      if (options.signal.aborted) {
        onAbort()
        return
      }
      options.signal.addEventListener('abort', onAbort, { once: true })
    }

    let stderr = ''
    child.stderr.on('data', (buf: Buffer) => {
      const text = buf.toString()
      stderr += text
      options.onStderr?.(text)
    })

    child.on('error', (err) => {
      options.signal?.removeEventListener('abort', onAbort)
      reject(err)
    })

    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', onAbort)
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg 退出码 ${code}\n${stderr.slice(-2000)}`))
    })
  })
}

export function runFfprobeJson(inputPath: string): Promise<Record<string, unknown>> {
  assertFfmpegAvailable()
  return new Promise((resolve, reject) => {
    const child = spawn(
      getFfprobePath(),
      [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        inputPath
      ],
      { windowsHide: true }
    )

    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (buf: Buffer) => {
      stdout += buf.toString()
    })
    child.stderr.on('data', (buf: Buffer) => {
      stderr += buf.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffprobe 失败: ${stderr || code}`))
        return
      }
      try {
        resolve(JSON.parse(stdout) as Record<string, unknown>)
      } catch (err) {
        reject(err)
      }
    })
  })
}

export function parseFfmpegTimeProgress(chunk: string, durationSec: number): number | null {
  const match = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(chunk)
  if (!match || durationSec <= 0) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const current = hours * 3600 + minutes * 60 + seconds
  return Math.min(99, Math.max(0, (current / durationSec) * 100))
}
