import { randomUUID } from 'crypto'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiJob, AiJobStatus } from '../../../shared/types'
import { addTaskHistory } from '../task-history'
import { toHistoryPayload } from './history-payload'

const jobs = new Map<string, AiJob>()
const abortControllers = new Map<string, AbortController>()

export function getAiJob(jobId: string): AiJob | null {
  return jobs.get(jobId) ?? null
}

export function listAiJobs(): AiJob[] {
  return Array.from(jobs.values()).sort((a, b) => b.startedAt - a.startedAt)
}

export function cancelAiJob(jobId: string): boolean {
  const ctrl = abortControllers.get(jobId)
  const job = jobs.get(jobId)
  if (job && (job.status === 'queued' || job.status === 'running')) {
    job.status = 'cancelled'
    job.message = '任务已取消'
    job.finishedAt = Date.now()
    jobs.set(jobId, job)
  }
  if (ctrl) {
    ctrl.abort()
    return true
  }
  return Boolean(job)
}

function emit(
  event: IpcMainInvokeEvent | null,
  job: AiJob
): void {
  jobs.set(job.id, { ...job })
  event?.sender.send('ai:jobProgress', { ...job })
  // 兼容现有进度条组件
  event?.sender.send('task:progress', {
    taskId: job.id,
    percent: job.percent,
    status:
      job.status === 'succeeded'
        ? 'done'
        : job.status === 'failed'
          ? 'error'
          : job.status === 'cancelled'
            ? 'cancelled'
            : 'running',
    message: job.message || job.error,
    currentFile: job.outputPath
  })
}

export interface RunAiJobOptions<T> {
  event: IpcMainInvokeEvent | null
  tool: string
  label: string
  providerId?: string
  /** 写入任务历史的请求快照 */
  input?: Record<string, unknown>
  /** 默认 true；音色试听等场景可关闭 */
  persistHistory?: boolean
  work: (ctx: {
    jobId: string
    signal: AbortSignal
    update: (partial: Partial<AiJob>) => void
  }) => Promise<T & { outputPath?: string; outputPaths?: string[] }>
}

export async function runAiJob<T>(
  options: RunAiJobOptions<T>
): Promise<T & { jobId: string }> {
  const jobId = randomUUID()
  const controller = new AbortController()
  abortControllers.set(jobId, controller)

  const input = toHistoryPayload(options.input) ?? options.input

  const job: AiJob = {
    id: jobId,
    tool: options.tool,
    label: options.label,
    status: 'running',
    percent: 0,
    message: '开始处理',
    startedAt: Date.now(),
    providerId: options.providerId as AiJob['providerId'],
    input
  }
  emit(options.event, job)

  const update = (partial: Partial<AiJob>): void => {
    const current = jobs.get(jobId)
    if (!current || current.status === 'cancelled') return
    const next = { ...current, ...partial }
    emit(options.event, next)
  }

  try {
    const result = await options.work({ jobId, signal: controller.signal, update })
    if (controller.signal.aborted) {
      throw new Error('任务已取消')
    }
    const output = toHistoryPayload(result)
    const done: AiJob = {
      ...jobs.get(jobId)!,
      status: 'succeeded',
      percent: 100,
      message: '完成',
      finishedAt: Date.now(),
      outputPath: result.outputPath,
      outputPaths: result.outputPaths,
      output
    }
    emit(options.event, done)
    if (options.persistHistory !== false) {
      addTaskHistory({
        tool: options.tool,
        label: options.label,
        startedAt: done.startedAt,
        finishedAt: done.finishedAt!,
        successCount: 1,
        failCount: 0,
        revealPath: result.outputPath || result.outputPaths?.[0],
        input,
        output
      })
    }
    return { ...result, jobId }
  } catch (err) {
    const cancelled = controller.signal.aborted || (err instanceof Error && err.message.includes('取消'))
    const errorText = err instanceof Error ? err.message : String(err)
    const failed: AiJob = {
      ...jobs.get(jobId)!,
      status: (cancelled ? 'cancelled' : 'failed') as AiJobStatus,
      percent: cancelled ? jobs.get(jobId)?.percent || 0 : 100,
      error: errorText,
      message: errorText,
      finishedAt: Date.now()
    }
    emit(options.event, failed)
    if (options.persistHistory !== false) {
      addTaskHistory({
        tool: options.tool,
        label: options.label,
        startedAt: failed.startedAt,
        finishedAt: failed.finishedAt!,
        successCount: 0,
        failCount: 1,
        input,
        error: errorText
      })
    }
    throw err
  } finally {
    abortControllers.delete(jobId)
  }
}

export async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new Error('任务已取消')
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(new Error('任务已取消'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function resetAiJobsForTests(): void {
  jobs.clear()
  abortControllers.clear()
}
