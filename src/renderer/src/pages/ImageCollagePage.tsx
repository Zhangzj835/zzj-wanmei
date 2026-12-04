import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { BatchItemResult, ImageCollageLayout, ImageInfo } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: ImageInfo | null
  error?: string
}

function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function ImageCollagePage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [layout, setLayout] = useState<ImageCollageLayout>('grid')
  const [gap, setGap] = useState(8)
  const [background, setBackground] = useState('#FFFFFF')
  const [columns, setColumns] = useState(0)
  const [cellMaxEdge, setCellMaxEdge] = useState(800)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onTaskProgress((p) => {
      if (p.status === 'running') setTaskId(p.taskId)
      if (taskId && p.taskId !== taskId && p.status !== 'running') return
      setProgress(p.percent)
      if (p.currentIndex && p.total) {
        setProgressLabel(
          `第 ${p.currentIndex}/${p.total} 个${p.currentFile ? `：${p.currentFile}` : ''}`
        )
      }
      if (p.status === 'error') {
        setMessage({ type: 'err', text: p.message || '拼图失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(
    () => files.filter((f) => f.info).length >= 2 && !running,
    [files, running]
  )

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries: FileEntry[] = []
    for (const path of paths) {
      try {
        entries.push({ path, info: await window.wanmeiAPI.probeImage(path) })
      } catch (err) {
        entries.push({
          path,
          info: null,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }
    setFiles(entries)
  }

  async function pickInputs(): Promise<void> {
    await loadPaths(await window.wanmeiAPI.openImagesDialog())
  }

  async function start(): Promise<void> {
    if (!canStart) return
    const valid = files.filter((f) => f.info).map((f) => f.path)
    setRunning(true)
    setProgress(0)
    setProgressLabel('')
    setMessage(null)
    setResults([])
    const startedAt = Date.now()
    try {
      const outputPath = await window.wanmeiAPI.defaultImageCollagePath(
        valid,
        outputDir || undefined
      )
      const batch = await window.wanmeiAPI.imageCollage({
        inputPaths: valid,
        outputPath,
        layout,
        gap,
        background,
        columns: columns > 0 ? columns : undefined,
        cellMaxEdge
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/image/collage',
        label: '拼图',
        startedAt,
        batch
      })
      setMessage({
        type: batch.failCount === 0 ? 'ok' : 'err',
        text: `完成：成功 ${batch.successCount}，失败 ${batch.failCount}`
      })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setRunning(false)
      setTaskId(null)
    }
  }

  const revealPath = results.find((r) => r.ok && r.outputPath)?.outputPath

  return (
    <div>
      <PageHeader
        title="拼图"
        description="将多张图片拼成一张：横向、纵向或网格。至少选择 2 张。"
      />
      <section className="panel">
        <FileDropZone
          label="输入图片（至少 2 张）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p: string[]) => void loadPaths(p)}
        />

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待拼图片">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · ${formatMB(f.info.size)}`
                      : f.error || '无法读取'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={running}
                  onClick={() => setFiles((prev) => prev.filter((x) => x.path !== f.path))}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="field" style={{ maxWidth: 240 }}>
          <label htmlFor="collage-layout">布局</label>
          <select
            id="collage-layout"
            value={layout}
            onChange={(e) => setLayout(e.target.value as ImageCollageLayout)}
          >
            <option value="grid">网格</option>
            <option value="horizontal">横向</option>
            <option value="vertical">纵向</option>
          </select>
        </div>

        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 140, marginTop: 0 }}>
            <label htmlFor="collage-gap">间距（px）</label>
            <input
              id="collage-gap"
              type="number"
              min={0}
              value={gap}
              onChange={(e) => setGap(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 140, marginTop: 0 }}>
            <label htmlFor="collage-bg">背景色</label>
            <input
              id="collage-bg"
              type="color"
              value={background}
              onChange={(e) => setBackground(e.target.value)}
            />
          </div>
          <div className="field" style={{ maxWidth: 160, marginTop: 0 }}>
            <label htmlFor="collage-cell">单格最长边</label>
            <input
              id="collage-cell"
              type="number"
              min={0}
              value={cellMaxEdge}
              onChange={(e) => setCellMaxEdge(Number(e.target.value))}
            />
            <p className="field-hint">0 表示不缩放</p>
          </div>
          {layout === 'grid' ? (
            <div className="field" style={{ maxWidth: 160, marginTop: 0 }}>
              <label htmlFor="collage-cols">列数（0=自动）</label>
              <input
                id="collage-cols"
                type="number"
                min={0}
                value={columns}
                onChange={(e) => setColumns(Number(e.target.value))}
              />
            </div>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="collage-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input
              id="collage-outdir"
              type="text"
              value={outputDir}
              readOnly
              placeholder="默认输出到首张图片同目录"
            />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void window.wanmeiAPI.openDirectoryDialog().then((d) => d && setOutputDir(d))}
            >
              选择目录
            </button>
            {outputDir ? (
              <button type="button" className="btn btn--ghost" onClick={() => setOutputDir('')}>
                清除
              </button>
            ) : null}
          </div>
        </div>

        {running ? <ProgressBar value={progress} label={progressLabel || '正在拼图…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始拼图
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!running || !taskId}
            onClick={() => taskId && void window.wanmeiAPI.cancelTask(taskId)}
          >
            取消
          </button>
          {revealPath ? (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void window.wanmeiAPI.showItemInFolder(revealPath)}
            >
              打开输出位置
            </button>
          ) : null}
        </div>

        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}

        {results.length > 0 ? (
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="结果">
            {results.map((r) => (
              <li key={r.outputPath || r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    {r.ok ? baseName(r.outputPath || '') : baseName(r.inputPath)}
                  </div>
                  <div className="file-list__meta">
                    {r.ok ? formatMB(r.sizeAfter || 0) : `失败：${r.error}`}
                  </div>
                </div>
                <span className={`tag ${r.ok ? 'tag--ok' : 'tag--err'}`}>{r.ok ? '成功' : '失败'}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
