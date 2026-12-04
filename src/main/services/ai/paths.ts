import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import { getUserSettings } from '../user-settings'

export function resolveAiOutputDir(explicit?: string): string {
  if (explicit && explicit.trim()) {
    ensureDir(explicit.trim())
    return explicit.trim()
  }
  const fromSettings = getUserSettings().defaultOutputDir?.trim()
  if (fromSettings) {
    ensureDir(fromSettings)
    return fromSettings
  }
  const fallback = join(getUserHomeSafe(), 'WanmeiAI')
  ensureDir(fallback)
  return fallback
}

export function buildAiOutputPath(dir: string, prefix: string, ext: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return join(dir, `${prefix}_${stamp}_${randomUUID().slice(0, 8)}.${ext}`)
}

export function ensureDir(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

function getUserHomeSafe(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { app } = require('electron') as typeof import('electron')
    return app.getPath('documents')
  } catch {
    return join(tmpdir(), 'wanmei-ai')
  }
}
