import { basename } from 'path'
import { randomUUID } from 'crypto'
import type { IpcMainInvokeEvent } from 'electron'
import type { BatchItemResult, BatchResult } from '../../shared/types'

const abortControllers = new Map<string, AbortController>()

export function cancelBatchTask(taskId: string): boolean {
  abortControllers.get(taskId)?.abort()
  return true
}

type BatchItem = { inputPath: string; outputPath: string }

type ProcessItem = (
  item: BatchItem,
  onProgress: (percent: number) => void,
  signal: AbortSignal
) => Promise<Partial<Omit<BatchItemResult, 'inputPath' | 'ok' | 'error'>>>

export async function runBatchTask(
  event: IpcMainInvokeEvent,
  items: BatchItem[],
  label: string,
  processItem: ProcessItem
): Promise<BatchResult> {
  const taskId = randomUUID()
  const controller = new AbortController()
  abortControllers.set(taskId, controller)
  const results: BatchItemResult[] = []
  const total = items.length

  try {
    for (let i = 0; i < total; i++) {
      if (controller.signal.aborted) {
        throw new Error('任务已取消')
      }
      const item = items[i]
      event.sender.send('task:progress', {
        taskId,
        percent: Math.round((i / total) * 100),
        status: 'running',
        currentIndex: i + 1,
        total,
        currentFile: basename(item.inputPath),
        message: `${label} ${i + 1}/${total}`
      })

      try {
        const extra = await processItem(
          item,
          (filePercent) => {
            const overall = ((i + filePercent / 100) / total) * 100
            event.sender.send('task:progress', {
              taskId,
              percent: Math.min(99, Math.round(overall)),
              status: 'running',
              currentIndex: i + 1,
              total,
              currentFile: basename(item.inputPath)
            })
          },
          controller.signal
        )
        results.push({
          inputPath: item.inputPath,
          outputPath: extra.outputPath ?? item.outputPath,
          ok: true,
          ...extra
        })
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.message.includes('取消'))) {
          throw err
        }
        results.push({
          inputPath: item.inputPath,
          outputPath: item.outputPath,
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }

    const successCount = results.filter((r) => r.ok).length
    event.sender.send('task:progress', {
      taskId,
      percent: 100,
      status: 'done',
      currentIndex: total,
      total
    })
    return {
      taskId,
      results,
      successCount,
      failCount: total - successCount
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const cancelled = message.includes('取消')
    event.sender.send('task:progress', {
      taskId,
      percent: Math.round((results.length / Math.max(total, 1)) * 100),
      status: cancelled ? 'cancelled' : 'error',
      message,
      currentIndex: results.length,
      total
    })
    if (cancelled) {
      return {
        taskId,
        results,
        successCount: results.filter((r) => r.ok).length,
        failCount: total - results.filter((r) => r.ok).length
      }
    }
    throw err
  } finally {
    abortControllers.delete(taskId)
  }
}
