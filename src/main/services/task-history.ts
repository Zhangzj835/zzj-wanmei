import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { app } from 'electron'
import type { TaskHistoryEntry } from '../../shared/types'

const MAX_ENTRIES = 50

function historyPath(): string {
  return join(app.getPath('userData'), 'wanmei-task-history.json')
}

export function listTaskHistory(): TaskHistoryEntry[] {
  try {
    const path = historyPath()
    if (!existsSync(path)) return []
    const raw = JSON.parse(readFileSync(path, 'utf8')) as TaskHistoryEntry[]
    if (!Array.isArray(raw)) return []
    return raw
      .filter((e) => e && typeof e.id === 'string')
      .sort((a, b) => b.finishedAt - a.finishedAt)
  } catch {
    return []
  }
}

export function addTaskHistory(entry: Omit<TaskHistoryEntry, 'id'>): TaskHistoryEntry {
  const full: TaskHistoryEntry = {
    id: randomUUID(),
    ...entry
  }
  const list = [full, ...listTaskHistory()].slice(0, MAX_ENTRIES)
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(historyPath(), JSON.stringify(list, null, 2), 'utf8')
  return full
}

export function clearTaskHistory(): void {
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(historyPath(), '[]', 'utf8')
}
