import type { TaskHistoryEntry } from '../../../../shared/types'

export function formatHistoryTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

export function summarizeHistoryInput(input?: Record<string, unknown>): string {
  if (!input) return ''
  for (const key of ['topic', 'prompt', 'text', 'inputPath'] as const) {
    const value = input[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim().length > 120 ? `${value.trim().slice(0, 120)}…` : value.trim()
    }
  }
  return ''
}

export function historyOutputText(output?: Record<string, unknown>): string | null {
  if (!output) return null
  if (typeof output.markdown === 'string') return output.markdown
  if (typeof output.text === 'string') return output.text
  return null
}

export function historyOutputPaths(entry: TaskHistoryEntry): string[] {
  const paths: string[] = []
  if (entry.revealPath) paths.push(entry.revealPath)
  const out = entry.output
  if (!out) return paths
  if (typeof out.outputPath === 'string' && !paths.includes(out.outputPath)) {
    paths.push(out.outputPath)
  }
  if (Array.isArray(out.outputPaths)) {
    for (const p of out.outputPaths) {
      if (typeof p === 'string' && !paths.includes(p)) paths.push(p)
    }
  }
  return paths
}

export function modelIdFromInput(input?: Record<string, unknown>): string | null {
  if (!input) return null
  const providerId = input.providerId
  const model = input.model
  if (typeof providerId === 'string' && typeof model === 'string' && providerId && model) {
    return `${providerId}:${model}`
  }
  return null
}
