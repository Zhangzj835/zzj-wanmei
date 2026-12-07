import type { WfShot } from '../../../shared/workflow-types'

/**
 * 从常见 Markdown 分镜表中抽出镜头。
 * 支持：
 * - 表格行：| 1 | 画面… | 台词… | 5 |
 * - 标题：## 镜头 1 / ### Shot 2
 * - 列表：1. 画面：… / 台词：…
 */
export function parseShotlistMarkdown(markdown: string): WfShot[] {
  const text = (markdown || '').trim()
  if (!text) return []

  const fromTable = parseMarkdownTable(text)
  if (fromTable.length) return fromTable

  const fromHeadings = parseHeadingBlocks(text)
  if (fromHeadings.length) return fromHeadings

  const fromList = parseNumberedList(text)
  if (fromList.length) return fromList

  // 兜底：整段作为一镜
  return [
    {
      index: 1,
      visual: text.slice(0, 500),
      voiceover: undefined
    }
  ]
}

function parseMarkdownTable(text: string): WfShot[] {
  const lines = text.split(/\r?\n/)
  const shots: WfShot[] = []
  let header: string[] | null = null

  for (const raw of lines) {
    const line = raw.trim()
    if (!line.startsWith('|')) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim())
    if (!cells.length) continue
    if (/^[-:\s|]+$/.test(line.replace(/\|/g, ''))) continue

    if (!header) {
      header = cells.map((c) => c.toLowerCase())
      continue
    }

    const idxCol = findCol(header, ['镜号', '镜头', 'shot', '序号', '#', 'no'])
    const visualCol = findCol(header, ['画面', '视觉', 'visual', '描述', '景别', '内容'])
    const voCol = findCol(header, ['台词', '旁白', '口播', 'voice', 'voiceover', '文案'])
    const durCol = findCol(header, ['时长', 'duration', '秒'])

    const visual =
      (visualCol >= 0 ? cells[visualCol] : '') ||
      cells.find((c, i) => i !== idxCol && i !== voCol && i !== durCol) ||
      ''
    if (!visual.trim()) continue

    const indexRaw = idxCol >= 0 ? cells[idxCol] : ''
    const index = Number.parseInt(String(indexRaw).replace(/\D/g, ''), 10) || shots.length + 1
    const voiceover = voCol >= 0 ? cells[voCol] : undefined
    const durationSec =
      durCol >= 0 ? Number.parseFloat(String(cells[durCol]).replace(/[^\d.]/g, '')) : undefined

    shots.push({
      index,
      visual: visual.trim(),
      voiceover: voiceover?.trim() || undefined,
      durationSec: Number.isFinite(durationSec) ? durationSec : undefined
    })
  }

  return normalizeShots(shots)
}

function findCol(header: string[], keys: string[]): number {
  return header.findIndex((h) => keys.some((k) => h.includes(k)))
}

function parseHeadingBlocks(text: string): WfShot[] {
  const parts = text.split(/(?=^#{1,4}\s*(?:镜头|镜|shot)\s*\d+)/im)
  const shots: WfShot[] = []
  for (const part of parts) {
    const m = part.match(/^#{1,4}\s*(?:镜头|镜|shot)\s*(\d+)\s*[:：.\-]?\s*(.*)$/im)
    if (!m) continue
    const index = Number.parseInt(m[1], 10)
    const title = m[2]?.trim() || undefined
    const body = part.replace(/^#{1,4}.+$/m, '').trim()
    const visual =
      pickField(body, ['画面', '视觉', '描述', 'visual']) ||
      body.split(/\n/).find((l) => l.trim() && !/^[-*]/.test(l.trim())) ||
      title ||
      body.slice(0, 200)
    const voiceover = pickField(body, ['台词', '旁白', '口播', 'voiceover', '文案'])
    const dur = pickField(body, ['时长', 'duration'])
    shots.push({
      index,
      title,
      visual: visual.trim(),
      voiceover: voiceover?.trim(),
      durationSec: dur ? Number.parseFloat(dur.replace(/[^\d.]/g, '')) : undefined
    })
  }
  return normalizeShots(shots)
}

function parseNumberedList(text: string): WfShot[] {
  const blocks = text.split(/(?=^\s*\d+[\.、]\s+)/m)
  const shots: WfShot[] = []
  for (const block of blocks) {
    const m = block.match(/^\s*(\d+)[\.、]\s+([\s\S]+)/)
    if (!m) continue
    const index = Number.parseInt(m[1], 10)
    const body = m[2].trim()
    const visual =
      pickField(body, ['画面', '视觉', '描述', 'visual']) || body.split(/[；;\n]/)[0] || body
    const voiceover = pickField(body, ['台词', '旁白', '口播', 'voiceover'])
    shots.push({
      index,
      visual: visual.trim(),
      voiceover: voiceover?.trim()
    })
  }
  return normalizeShots(shots)
}

function pickField(body: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const re = new RegExp(`${key}\\s*[:：]\\s*(.+)`, 'i')
    const m = body.match(re)
    if (m?.[1]) return m[1].trim()
  }
  return undefined
}

function normalizeShots(shots: WfShot[]): WfShot[] {
  return shots
    .filter((s) => s.visual?.trim())
    .sort((a, b) => a.index - b.index)
    .map((s, i) => ({ ...s, index: s.index || i + 1 }))
}
