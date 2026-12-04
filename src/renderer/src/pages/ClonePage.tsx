import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { BatchItemResult, VideoInfo } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

export function ClonePage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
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
        setMessage({ type: 'err', text: p.message || '克隆失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(() => files.some((f) => f.info) && !running, [files, running])

  async function pickInputs(): Promise<void> {
    setMessage(null)
    setResults([])
    const paths = await window.wanmeiAPI.openVideosDialog()
    if (!paths.length) return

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

    try {
      const items = []
      for (const file of valid) {
        const outputPath = await window.wanmeiAPI.defaultClonePath(
          file.path,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.cloneBatch({ items })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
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
        title="克隆视频"
        description="支持批量克隆。改写元数据生成新文件，默认流复制；完成后展示每个文件的 MD5 对比。"
      />

      <section className="panel">
        <div className="field">
          <label>输入视频（可多选）</label>
          <div className="field__row">
            <button type="button" className="btn btn--secondary" onClick={() => void pickInputs()}>
              选择文件
            </button>
            <span className="field-hint">已选 {files.length} 个</span>
          </div>
        </div>

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待克隆文件">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · ${(f.info.size / (1024 * 1024)).toFixed(2)} MB`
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

        <div className="field">
          <label htmlFor="clone-outdir">输出目录（可选，默认与各源文件同目录）</label>
          <div className="field__row">
            <input
              id="clone-outdir"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在克隆…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量克隆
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="克隆结果">
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
                  <div className="file-list__meta">
                    {r.ok
                      ? `MD5 ${r.md5Before?.slice(0, 8)}… → ${r.md5After?.slice(0, 8)}…`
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
