import type { BatchResult } from '../../../shared/types'

export async function recordBatchHistory(options: {
  tool: string
  label: string
  startedAt: number
  batch: BatchResult
}): Promise<void> {
  const revealPath = options.batch.results.find((r) => r.ok && r.outputPath)?.outputPath
  try {
    await window.wanmeiAPI.addTaskHistory({
      tool: options.tool,
      label: options.label,
      startedAt: options.startedAt,
      finishedAt: Date.now(),
      successCount: options.batch.successCount,
      failCount: options.batch.failCount,
      revealPath
    })
  } catch {
    /* 历史写入失败不影响主流程 */
  }
}
