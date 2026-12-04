import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { BatchItemResult, ImageInfo, WatermarkPosition } from '../../../shared/types'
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

const POSITIONS: Array<{ value: WatermarkPosition; label: string }> = [
  { value: 'tl', label: '左上' },
  { value: 'tc', label: '中上' },
  { value: 'tr', label: '右上' },
  { value: 'ml', label: '左中' },
  { value: 'mc', label: '正中' },
  { value: 'mr', label: '右中' },
  { value: 'bl', label: '左下' },
  { value: 'bc', label: '中下' },
  { value: 'br', label: '右下' }
]

export function ImageLogoWatermarkPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [logoPath, setLogoPath] = useState('')
  const [outputDir, setOutputDir] = useState('')
  const [position, setPosition] = useState<WatermarkPosition>('br')
  const [opacity, setOpacity] = useState(0.85)
  const [scalePercent, setScalePercent] = useState(20)
  const [margin, setMargin] = useState(16)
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
        setMessage({ type: 'err', text: p.message || 'Logo 水印失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(
    () => files.some((f) => f.info) && Boolean(logoPath) && !running,
    [files, logoPath, running]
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

  async function pickLogo(): Promise<void> {
    const path = await window.wanmeiAPI.openImageDialog()
    if (path) setLogoPath(path)
  }

  async function start(): Promise<void> {
    if (!canStart) return
    const valid = files.filter((f) => f.info)
    setRunning(true)
    setProgress(0)
    setProgressLabel('')
    setMessage(null)
    setResults([])
    const startedAt = Date.now()
    try {
      const items = []
      for (const file of valid) {
        items.push({
          inputPath: file.path,
          outputPath: await window.wanmeiAPI.defaultImageLogoWatermarkPath(
            file.path,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.imageLogoWatermarkBatch({
        items,
        logoPath,
        position,
        opacity,
        scalePercent,
        margin
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/image/logo-watermark',
        label: 'Logo 水印',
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
        title="Logo 水印"
        description="批量为图片叠加 Logo / 贴图水印，可设置位置、透明度、相对宽度与边距。"
      />
      <section className="panel">
        <FileDropZone
          label="输入图片（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p: string[]) => void loadPaths(p)}
        />

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待加水印图片">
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

        <div className="field">
          <label htmlFor="logo-path">Logo 图片</label>
          <div className="field__row">
            <input
              id="logo-path"
              type="text"
              value={logoPath}
              readOnly
              placeholder="选择 PNG/JPG Logo（建议透明底）"
            />
            <button type="button" className="btn btn--secondary" onClick={() => void pickLogo()}>
              选择 Logo
            </button>
          </div>
        </div>

        <div className="field" style={{ maxWidth: 240 }}>
          <label htmlFor="logo-pos">位置</label>
          <select
            id="logo-pos"
            value={position}
            onChange={(e) => setPosition(e.target.value as WatermarkPosition)}
          >
            {POSITIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 160, marginTop: 0 }}>
            <label htmlFor="logo-opacity">透明度（0–1）</label>
            <input
              id="logo-opacity"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 180, marginTop: 0 }}>
            <label htmlFor="logo-scale">宽度占比（%）</label>
            <input
              id="logo-scale"
              type="number"
              min={1}
              max={100}
              value={scalePercent}
              onChange={(e) => setScalePercent(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 140, marginTop: 0 }}>
            <label htmlFor="logo-margin">边距（px）</label>
            <input
              id="logo-margin"
              type="number"
              min={0}
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="logo-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input
              id="logo-outdir"
              type="text"
              value={outputDir}
              readOnly
              placeholder="未指定则输出到源文件旁"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在叠加…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量加水印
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
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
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
