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

export function VideoConcatPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const { outputDir, pickOutputDir, clearOutputDir } = useOutputDir()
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
        setMessage({ type: 'err', text: p.message || '拼接失败' })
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

  function move(index: number, dir: -1 | 1): void {
    setFiles((prev) => {
      const next = [...prev]
      const j = index + dir
      if (j < 0 || j >= next.length) return prev
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
  }

  async function loadPaths(paths: string[], append = false): Promise<void> {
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
    setFiles((prev) => (append ? [...prev, ...entries] : entries))
  }

  async function start(): Promise<void> {
    if (!canStart) return
    const valid = files.filter((f) => f.info).map((f) => f.path)
    setRunning(true)
    setProgress(0)
    setMessage(null)
    setResults([])
    const startedAt = Date.now()
    try {
      const outputPath = await window.wanmeiAPI.defaultVideoConcatPath(
        valid,
        outputDir || undefined
      )
      const batch = await window.wanmeiAPI.videoConcat({ inputPaths: valid, outputPath })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/concat',
        label: '多段拼接',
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
        title="多段拼接"
        description="按列表顺序拼接多段视频。优先流复制；编码不一致时自动统一转码后拼接。"
      />
      <section className="panel">
        <FileDropZone
          label="输入视频（至少 2 个）"
          count={files.length}
          disabled={running}
          onPick={() => void window.wanmeiAPI.openVideosDialog().then((p) => loadPaths(p, true))}
          onPaths={(p) => void loadPaths(p, true)}
        />
        {files.length > 0 ? (
          <ul className="file-list">
            {files.map((f, i) => (
              <li key={`${f.path}-${i}`} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    {i + 1}. {baseName(f.path)}
                  </div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · ${formatDuration(f.info.duration)}`
                      : f.error || '无法读取'}
                  </div>
                </div>
                <div className="field__row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={running || i === 0}
                    onClick={() => move(i, -1)}
                  >
                    上移
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={running || i === files.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    下移
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={running}
                    onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    移除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="field">
          <label htmlFor="vcat-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input id="vcat-outdir" type="text" value={outputDir} readOnly placeholder="未指定则输出到首个源文件旁" />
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在拼接…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始拼接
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
          <ul className="file-list" style={{ marginTop: 16 }}>
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.outputPath || r.inputPath)}</div>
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
