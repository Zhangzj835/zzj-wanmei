/** Electron 拖放的 File 带有 path 字段 */
export function pathsFromFileList(list: FileList | File[] | null | undefined): string[] {
  if (!list) return []
  const files = Array.from(list)
  const paths: string[] = []
  for (const file of files) {
    const p = (file as File & { path?: string }).path
    if (p) paths.push(p)
  }
  return paths
}

export function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

export function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}
