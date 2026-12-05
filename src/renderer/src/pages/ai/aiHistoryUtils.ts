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

export function historyOutputMarkdown(output?: Record<string, unknown>): string | null {
  if (!output) return null
  if (typeof output.markdown === 'string') return output.markdown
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

export type HistoryMediaKind = 'image' | 'audio' | 'video' | 'other'

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.svg'])
const AUDIO_EXT = new Set(['.mp3', '.m4a', '.wav', '.flac', '.ogg', '.aac', '.opus'])
const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v'])
const TEXT_DOC_EXT = new Set(['.md', '.markdown', '.txt'])

function pathExt(filePath: string): string {
  const base = filePath.split(/[\\/]/).pop() || filePath
  const dot = base.lastIndexOf('.')
  return dot >= 0 ? base.slice(dot).toLowerCase() : ''
}

export function mediaKindFromPath(filePath: string): HistoryMediaKind {
  const ext = pathExt(filePath)
  if (IMAGE_EXT.has(ext)) return 'image'
  if (AUDIO_EXT.has(ext)) return 'audio'
  if (VIDEO_EXT.has(ext)) return 'video'
  return 'other'
}

/** 脚本 / 文案类文本文件，详情应展示正文而非路径 */
export function isTextDocPath(filePath: string): boolean {
  return TEXT_DOC_EXT.has(pathExt(filePath))
}

export function historyTextDocPaths(entry: TaskHistoryEntry): string[] {
  return historyOutputPaths(entry).filter(isTextDocPath)
}

export function historyMediaPaths(entry: TaskHistoryEntry): string[] {
  return historyOutputPaths(entry).filter((p) => !isTextDocPath(p))
}

/** 输出是否仅含路径类字段（无文本正文） */
export function isPathOnlyOutput(output?: Record<string, unknown>): boolean {
  if (!output) return false
  if (historyOutputText(output)) return false
  const keys = Object.keys(output)
  if (!keys.length) return false
  return keys.every((k) => k === 'outputPath' || k === 'outputPaths' || k === 'revealPath')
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
