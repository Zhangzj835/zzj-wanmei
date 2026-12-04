import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { loadVideoEntries } from '../utils/loadMediaEntries'
import type { BatchItemResult, ThumbnailMode, VideoInfo } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function ThumbnailPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [mode, setMode] = useState<ThumbnailMode>('cover')
  const [timeSec, setTimeSec] = useState(1)
  const [intervalSec, setIntervalSec] = useState(5)
  const [imageFormat, setImageFormat] = useState<'jpg' | 'png'>('jpg')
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
        setMessage({ type: 'err', text: p.message || '截图失败' })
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
    if (mode === 'cover') return timeSec >= 0
    return intervalSec >= 0.5
  }, [files, running, mode, timeSec, intervalSec])

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    setFiles(await loadVideoEntries(paths))
  }

  async function pickInputs(): Promise<void> {
    await loadPaths(await window.wanmeiAPI.openVideosDialog())
  }

  function removeFile(path: string): void {
    setFiles((prev) => prev.filter((f) => f.path !== path))
  }

  async function pickOutputDir(): Promise<void> {
    const dir = await window.wanmeiAPI.openDirectoryDialog()
    if (dir) setOutputDir(dir)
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
        const outputPath = await window.wanmeiAPI.defaultThumbnailPath(
          file.path,
          mode,
          imageFormat,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.thumbnailBatch({
        items,
        mode,
        timeSec: mode === 'cover' ? timeSec : undefined,
        intervalSec: mode === 'interval' ? intervalSec : undefined,
        imageFormat
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/thumbnail',
        label: '截取封面',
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

  async function cancel(): Promise<void> {
    if (taskId) await window.wanmeiAPI.cancelTask(taskId)
  }

  const revealPath = results.find((r) => r.ok && r.outputPath)?.outputPath

  return (
    <div>
      <PageHeader
        title="截取封面"
        description="批量截取视频封面，或按固定间隔导出多帧缩略图。"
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
          <ul className="file-list" aria-label="待截图文件">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · 时长 ${formatDuration(f.info.duration)}`
                      : f.error || '无法读取'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={running}
                  onClick={() => removeFile(f.path)}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="field" style={{ maxWidth: 240 }}>
          <label htmlFor="thumb-mode">模式</label>
          <select
            id="thumb-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ThumbnailMode)}
          >
            <option value="cover">单张封面</option>
            <option value="interval">按间隔多帧</option>
          </select>
        </div>

        {mode === 'cover' ? (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="thumb-time">截取时间（秒）</label>
            <input
              id="thumb-time"
              type="number"
              min={0}
              step={0.1}
              value={timeSec}
              onChange={(e) => setTimeSec(Number(e.target.value))}
            />
          </div>
        ) : (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="thumb-interval">间隔（秒）</label>
            <input
              id="thumb-interval"
              type="number"
              min={0.5}
              step={0.5}
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
            />
            <p className="field-hint">多帧将输出到「原名_thumbs」目录。</p>
          </div>
        )}

        <div className="field" style={{ maxWidth: 240 }}>
          <label htmlFor="thumb-format">图片格式</label>
          <select
            id="thumb-format"
            value={imageFormat}
            onChange={(e) => setImageFormat(e.target.value as 'jpg' | 'png')}
          >
            <option value="jpg">JPG</option>
            <option value="png">PNG</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="thumb-outdir">输出目录（可选，默认与各源文件同目录）</label>
          <div className="field__row">
            <input
              id="thumb-outdir"
              type="text"
              value={outputDir}
              readOnly
              placeholder="未指定则输出到源文件旁"
            />
            <button type="button" className="btn btn--secondary" onClick={() => void pickOutputDir()}>
              选择目录
            </button>
            {outputDir ? (
              <button type="button" className="btn btn--ghost" onClick={() => setOutputDir('')}>
                清除
              </button>
            ) : null}
          </div>
        </div>

        {running ? <ProgressBar value={progress} label={progressLabel || '正在截图…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量截图
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!running || !taskId}
            onClick={() => void cancel()}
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="截图结果">
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
                  <div className="file-list__meta">
                    {r.ok
                      ? mode === 'interval'
                        ? `生成 ${r.sizeAfter || 0} 张`
                        : '已生成封面'
                      : `失败：${r.error}`}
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
