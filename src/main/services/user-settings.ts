import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type { UserSettings } from '../../shared/types'

const DEFAULTS: UserSettings = {
  defaultOutputDir: '',
  preferGpu: true
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'wanmei-settings.json')
}

export function getUserSettings(): UserSettings {
  try {
    const path = settingsPath()
    if (!existsSync(path)) return { ...DEFAULTS }
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<UserSettings>
    return {
      defaultOutputDir:
        typeof raw.defaultOutputDir === 'string' ? raw.defaultOutputDir : DEFAULTS.defaultOutputDir,
      preferGpu: typeof raw.preferGpu === 'boolean' ? raw.preferGpu : DEFAULTS.preferGpu
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function setUserSettings(partial: Partial<UserSettings>): UserSettings {
  const next: UserSettings = {
    ...getUserSettings(),
    ...partial
  }
  if (typeof partial.defaultOutputDir === 'string') {
    next.defaultOutputDir = partial.defaultOutputDir
  }
  if (typeof partial.preferGpu === 'boolean') {
    next.preferGpu = partial.preferGpu
  }
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}
