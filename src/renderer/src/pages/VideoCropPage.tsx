import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { useOutputDir } from '../hooks/useOutputDir'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { baseName, formatMB } from '../utils/filePaths'
import type {
  BatchItemResult,
  VideoCropMode,
  VideoCropRatio,
  VideoInfo
} from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

export function VideoCropPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const { outputDir, pickOutputDir, clearOutputDir } = useOutputDir()
  const [mode, setMode] = useState<VideoCropMode>('ratio')
  const [ratio, setRatio] = useState<VideoCropRatio>('16:9')
  const [left, setLeft] = useState(0)
  const [top, setTop] = useState(0)
  const [width, setWidth] = useState(1280)
  const [height, setHeight] = useState(720)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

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
        setMessage({ type: 'err', text: p.message || '裁剪失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(() => {
    if (!files.some((f) => f.info) || running) return false
    if (mode === 'custom') return width > 0 && height > 0
    return true
  }, [files, running, mode, width, height])

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries: FileEntry[] = []
    for (const path of paths) {
      try {
        entries.push({ path, info: await window.wanmeiAPI.probeVideo(path) })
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
    const paths = await window.wanmeiAPI.openVideosDialog()
    await loadPaths(paths)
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
          outputPath: await window.wanmeiAPI.defaultVideoCropPath(
            file.path,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.videoCropBatch({
        items,
        mode,
        ratio: mode === 'ratio' ? ratio : undefined,
        left: mode === 'custom' ? left : undefined,
        top: mode === 'custom' ? top : undefined,
        width: mode === 'custom' ? width : undefined,
        height: mode === 'custom' ? height : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/crop',
        label: '画面裁剪',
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
        title="画面裁剪"
        description="按比例居中裁剪，或指定像素区域。适合改成 16:9 / 9:16 / 1:1 等发布比例。"
      />
      <section className="panel">
        <FileDropZone
          label="输入视频（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p) => void loadPaths(p)}
        />
        {files.length > 0 ? (
          <ul className="file-list" aria-label="待裁剪视频">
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
          <label htmlFor="vcrop-mode">裁剪模式</label>
          <select
            id="vcrop-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as VideoCropMode)}
          >
            <option value="ratio">比例居中裁剪</option>
            <option value="custom">自定义像素区域</option>
          </select>
        </div>

        {mode === 'ratio' ? (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="vcrop-ratio">目标比例</label>
            <select
              id="vcrop-ratio"
              value={ratio}
              onChange={(e) => setRatio(e.target.value as VideoCropRatio)}
            >
              {(['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'] as VideoCropRatio[]).map(
                (r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                )
              )}
            </select>
          </div>
        ) : (
          <div className="field__row" style={{ gap: 12, flexWrap: 'wrap' }}>
            {(
              [
                ['left', left, setLeft, '左'],
                ['top', top, setTop, '上'],
                ['width', width, setWidth, '宽'],
                ['height', height, setHeight, '高']
              ] as const
            ).map(([key, val, setter, lab]) => (
              <div key={key} className="field" style={{ maxWidth: 120, margin: 0 }}>
                <label htmlFor={`vcrop-${key}`}>{lab}</label>
                <input
                  id={`vcrop-${key}`}
                  type="number"
                  min={0}
                  value={val}
                  onChange={(e) => setter(Number(e.target.value))}
                />
              </div>
            ))}
          </div>
        )}

        <div className="field">
          <label htmlFor="vcrop-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input
              id="vcrop-outdir"
              type="text"
              value={outputDir}
              readOnly
              placeholder="未指定则输出到源文件旁"
            />
            <button type="button" className="btn btn--secondary" onClick={() => void pickOutputDir()}>
              选择目录
            </button>
            {outputDir ? (
              <button type="button" className="btn btn--ghost" onClick={clearOutputDir}>
                清除
              </button>
            ) : null}
          </div>
        </div>

        {running ? <ProgressBar value={progress} label={progressLabel || '正在裁剪…'} /> : null}

        <div className="actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canStart}
            onClick={() => void start()}
          >
            开始批量裁剪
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="裁剪结果">
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
                  <div className="file-list__meta">
                    {r.ok ? `输出 ${formatMB(r.sizeAfter || 0)}` : `失败：${r.error}`}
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
