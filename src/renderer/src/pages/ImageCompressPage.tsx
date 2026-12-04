import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { BatchItemResult, ImageInfo } from '../../../shared/types'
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

export function ImageCompressPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [mode, setMode] = useState<'size' | 'quality'>('quality')
  const [maxSizeMB, setMaxSizeMB] = useState(1)
  const [quality, setQuality] = useState(80)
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
        setMessage({ type: 'err', text: p.message || '压缩失败' })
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
    if (mode === 'size') return maxSizeMB > 0
    return quality >= 1 && quality <= 100
  }, [files, running, mode, maxSizeMB, quality])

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
        const outputPath = await window.wanmeiAPI.defaultImageCompressPath(
          file.path,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.imageCompressBatch({
        items,
        maxSizeMB: mode === 'size' ? maxSizeMB : undefined,
        quality: mode === 'quality' ? quality : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/image/compress',
        label: '图片压缩',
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
        title="图片压缩"
        description="批量压缩图片。可按质量（1–100）或目标最大体积（MB）；已小于目标体积的文件将直接复制。"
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
          <ul className="file-list" aria-label="待压缩图片">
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
                  onClick={() => removeFile(f.path)}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="field">
          <label htmlFor="img-compress-mode">压缩模式</label>
          <select
            id="img-compress-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'size' | 'quality')}
          >
            <option value="quality">按质量</option>
            <option value="size">按最大体积</option>
          </select>
        </div>

        {mode === 'size' ? (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="img-compress-max">最大体积（MB）</label>
            <input
              id="img-compress-max"
              type="number"
              min={0.05}
              step={0.1}
              value={maxSizeMB}
              onChange={(e) => setMaxSizeMB(Number(e.target.value))}
            />
            <p className="field-hint">PNG 若无法压到目标体积，将自动转为 JPG。</p>
          </div>
        ) : (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="img-compress-q">质量（1–100，越大越清晰）</label>
            <input
              id="img-compress-q"
              type="number"
              min={1}
              max={100}
              step={1}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
          </div>
        )}

        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="img-compress-outdir">输出目录（可选，默认与各源文件同目录）</label>
          <div className="field__row">
            <input
              id="img-compress-outdir"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在压缩…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量压缩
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="压缩结果">
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
                  <div className="file-list__meta">
                    {r.ok
                      ? `${formatMB(r.sizeBefore || 0)} → ${formatMB(r.sizeAfter || 0)}${
                          r.compressed === false ? '（无需压缩）' : ''
                        }`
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
