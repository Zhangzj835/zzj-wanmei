import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type {
  BatchItemResult,
  ImageCropMode,
  ImageCropRatio,
  ImageInfo
} from '../../../shared/types'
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

export function ImageCropPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [mode, setMode] = useState<ImageCropMode>('ratio')
  const [ratio, setRatio] = useState<ImageCropRatio>('1:1')
  const [left, setLeft] = useState(0)
  const [top, setTop] = useState(0)
  const [width, setWidth] = useState(800)
  const [height, setHeight] = useState(800)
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
          outputPath: await window.wanmeiAPI.defaultImageCropPath(file.path, outputDir || undefined)
        })
      }
      const batch = await window.wanmeiAPI.imageCropBatch({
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
        tool: '/image/crop',
        label: '裁剪',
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
        title="图片裁剪"
        description="按比例居中裁剪，或指定像素区域裁剪。适合头像、封面与证件照比例。"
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
          <ul className="file-list" aria-label="待裁剪图片">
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
          <label htmlFor="crop-mode">裁剪模式</label>
          <select
            id="crop-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ImageCropMode)}
          >
            <option value="ratio">比例居中裁剪</option>
            <option value="custom">自定义区域</option>
          </select>
        </div>

        {mode === 'ratio' ? (
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="crop-ratio">比例</label>
            <select
              id="crop-ratio"
              value={ratio}
              onChange={(e) => setRatio(e.target.value as ImageCropRatio)}
            >
              <option value="1:1">1:1</option>
              <option value="4:3">4:3</option>
              <option value="3:4">3:4</option>
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="3:2">3:2</option>
              <option value="2:3">2:3</option>
            </select>
          </div>
        ) : (
          <div className="field__row" style={{ gap: 12, flexWrap: 'wrap' }}>
            {(
              [
                ['left', left, setLeft, 'X'],
                ['top', top, setTop, 'Y'],
                ['width', width, setWidth, '宽'],
                ['height', height, setHeight, '高']
              ] as const
            ).map(([key, val, setter, label]) => (
              <div key={key} className="field" style={{ maxWidth: 120, marginTop: 0 }}>
                <label htmlFor={`crop-${key}`}>{label}</label>
                <input
                  id={`crop-${key}`}
                  type="number"
                  min={key === 'width' || key === 'height' ? 1 : 0}
                  value={val}
                  onChange={(e) => setter(Number(e.target.value))}
                />
              </div>
            ))}
          </div>
        )}

        <div className="field">
          <label htmlFor="crop-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input
              id="crop-outdir"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在裁剪…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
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
