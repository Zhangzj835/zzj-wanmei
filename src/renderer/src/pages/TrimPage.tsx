import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { useOutputDir } from '../hooks/useOutputDir'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { baseName, formatDuration, formatMB } from '../utils/filePaths'
import type { BatchItemResult, VideoInfo } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

export function TrimPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const { outputDir, pickOutputDir, clearOutputDir } = useOutputDir()
  const [startSec, setStartSec] = useState(0)
  const [endSec, setEndSec] = useState(10)
  const [precise, setPrecise] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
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
        setMessage({ type: 'err', text: p.message || '截取失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const firstValid = useMemo(() => files.find((f) => f.info) || null, [files])

  const maxDuration = useMemo(() => {
    const durations = files.filter((f) => f.info).map((f) => f.info!.duration)
    if (!durations.length) return 0
    return Math.min(...durations)
  }, [files])

  const canStart = useMemo(() => {
    if (!files.some((f) => f.info) || running) return false
    return endSec > startSec && startSec >= 0
  }, [files, running, startSec, endSec])

  useEffect(() => {
    if (!firstValid?.path) {
      setPreviewUrl(null)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      setPreviewLoading(true)
      void window.wanmeiAPI
        .previewVideoFrame(firstValid.path, startSec)
        .then((r) => {
          if (!cancelled) setPreviewUrl(r.dataUrl)
        })
        .catch(() => {
          if (!cancelled) setPreviewUrl(null)
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false)
        })
    }, 280)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [firstValid?.path, startSec])

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries: FileEntry[] = []
    for (const path of paths) {
      try {
        const info = await window.wanmeiAPI.probeVideo(path)
        entries.push({ path, info })
      } catch (err) {
        entries.push({
          path,
          info: null,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }
    setFiles(entries)
    const shortest = entries
      .filter((e) => e.info)
      .map((e) => e.info!.duration)
      .sort((a, b) => a - b)[0]
    if (shortest && shortest > 0) {
      setStartSec(0)
      setEndSec(Math.min(10, Math.floor(shortest * 10) / 10))
    }
  }

  function removeFile(path: string): void {
    setFiles((prev) => prev.filter((f) => f.path !== path))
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
        const outputPath = await window.wanmeiAPI.defaultTrimPath(
          file.path,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.trimBatch({
        items,
        startSec,
        endSec,
        precise
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/trim',
        label: '截取片段',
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
        title="截取片段"
        description="按起止时间批量截取视频。默认流复制（快，切点在关键帧）；可开启精确裁切重编码。起止处可预览首个视频帧。"
      />

      <section className="panel">
        <FileDropZone
          label="输入视频（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void window.wanmeiAPI.openVideosDialog().then((p) => loadPaths(p))}
          onPaths={(p) => void loadPaths(p)}
        />

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待截取文件">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `时长 ${formatDuration(f.info.duration)} · ${formatMB(f.info.size)}`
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

        <div className="trim-preview-row">
          <div className="field__row" style={{ gap: 16, flexWrap: 'wrap', flex: 1 }}>
            <div className="field" style={{ maxWidth: 180, margin: 0 }}>
              <label htmlFor="trim-start">开始（秒）</label>
              <input
                id="trim-start"
                type="number"
                min={0}
                step={0.1}
                max={maxDuration || undefined}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
              />
            </div>
            <div className="field" style={{ maxWidth: 180, margin: 0 }}>
              <label htmlFor="trim-end">结束（秒）</label>
              <input
                id="trim-end"
                type="number"
                min={0}
                step={0.1}
                max={maxDuration || undefined}
                value={endSec}
                onChange={(e) => setEndSec(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="trim-preview" aria-live="polite">
            {previewLoading ? (
              <div className="trim-preview__placeholder">预览加载中…</div>
            ) : previewUrl ? (
              <img src={previewUrl} alt={`预览 ${startSec}s`} className="trim-preview__img" />
            ) : (
              <div className="trim-preview__placeholder">选择视频后预览起点帧</div>
            )}
          </div>
        </div>
        {maxDuration > 0 ? (
          <p className="field-hint">
            最短视频时长约 {formatDuration(maxDuration)}，结束时间勿超过此时长。
          </p>
        ) : null}

        <label className="checkbox">
          <input
            type="checkbox"
            checked={precise}
            onChange={(e) => setPrecise(e.target.checked)}
          />
          精确裁切（重编码，切点更准，速度较慢）
        </label>

        <div className="field">
          <label htmlFor="trim-outdir">输出目录（可选，默认与各源文件同目录）</label>
          <div className="field__row">
            <input
              id="trim-outdir"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在截取…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量截取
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="截取结果">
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
