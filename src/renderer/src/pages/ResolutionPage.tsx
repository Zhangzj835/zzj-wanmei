import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { loadVideoEntries } from '../utils/loadMediaEntries'
import {
  RESOLUTION_PRESETS,
  type BatchItemResult,
  type GpuCapabilities,
  type ResolutionPreset,
  type ScaleMode,
  type VideoInfo
} from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

function formatDuration(sec: number): string {
  if (!sec || Number.isNaN(sec)) return '-'
  const s = Math.floor(sec % 60)
  const m = Math.floor((sec / 60) % 60)
  const h = Math.floor(sec / 3600)
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

export function ResolutionPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [preset, setPreset] = useState<ResolutionPreset>('720p')
  const [width, setWidth] = useState(720)
  const [height, setHeight] = useState(1280)
  const [fixedWidth, setFixedWidth] = useState(true)
  const [useGpu, setUseGpu] = useState(true)
  const [enableMaxSize, setEnableMaxSize] = useState(false)
  const [maxSizeMB, setMaxSizeMB] = useState(50)
  const [gpu, setGpu] = useState<GpuCapabilities | null>(null)
  const [previewSize, setPreviewSize] = useState<{ width: number; height: number } | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const scaleMode: ScaleMode = fixedWidth ? 'fixedWidth' : 'exact'

  useEffect(() => {
    void Promise.all([
      window.wanmeiAPI.getGpuCapabilities(),
      window.wanmeiAPI.getUserSettings()
    ]).then(([caps, settings]) => {
      setGpu(caps)
      setUseGpu(Boolean(caps.recommendGpu && settings.preferGpu))
      if (settings.defaultOutputDir) setOutputDir(settings.defaultOutputDir)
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
        setMessage({ type: 'err', text: p.message || '处理失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  useEffect(() => {
    if (preset === 'custom') return
    const p = RESOLUTION_PRESETS[preset]
    setWidth(p.width)
    setHeight(p.height)
  }, [preset])

  useEffect(() => {
    const first = files.find((f) => f.info)
    if (!first?.info) {
      setPreviewSize(null)
      return
    }
    void window.wanmeiAPI
      .previewTargetSize(first.path, width, height, scaleMode)
      .then(setPreviewSize)
      .catch(() => setPreviewSize(null))
  }, [files, width, height, scaleMode])

  const canStart = useMemo(
    () => files.length > 0 && width > 1 && (fixedWidth || height > 1) && !running,
    [files, width, height, fixedWidth, running]
  )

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
    if (!valid.length) {
      setMessage({ type: 'err', text: '没有可处理的有效视频' })
      return
    }

    setRunning(true)
    setProgress(0)
    setProgressLabel('')
    setMessage(null)
    setResults([])
    const startedAt = Date.now()

    try {
      const items = []
      for (const file of valid) {
        const target = await window.wanmeiAPI.previewTargetSize(
          file.path,
          width,
          height,
          scaleMode
        )
        const outputPath = await window.wanmeiAPI.defaultResolutionPath(
          file.path,
          target.width,
          target.height,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.changeResolutionBatch({
        items,
        width,
        height,
        scaleMode,
        useGpu: Boolean(useGpu && gpu?.recommendGpu),
        maxSizeMB: enableMaxSize && maxSizeMB > 0 ? maxSizeMB : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/resolution',
        label: '修改分辨率',
        startedAt,
        batch
      })
      const compressedCount = batch.results.filter((r) => r.ok && r.compressed).length
      setMessage({
        type: batch.failCount === 0 ? 'ok' : 'err',
        text: `完成：成功 ${batch.successCount}，失败 ${batch.failCount}${
          compressedCount ? `，其中 ${compressedCount} 个因超限已二次压缩` : ''
        }`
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
        title="修改视频分辨率"
        description="支持批量。可设置最大体积（MB），改分辨率后若仍超限会自动压缩。"
      />

      <section className="panel">
        {gpu ? (
          <div className={`status ${gpu.recommendGpu ? 'status--ok' : 'status--err'}`} style={{ marginTop: 0 }}>
            {gpu.summary}
          </div>
        ) : (
          <p className="field-hint">正在检测 GPU…</p>
        )}

        <div style={{ marginTop: 16 }}>
          <FileDropZone
            label="输入视频（可多选）"
            count={files.length}
            disabled={running}
            onPick={() => void pickInputs()}
            onPaths={(p) => void loadPaths(p)}
          />
        </div>

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待处理文件">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · ${formatDuration(f.info.duration)} · ${f.info.codec}`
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
          <label htmlFor="res-preset">分辨率预设</label>
          <select
            id="res-preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as ResolutionPreset)}
          >
            <option value="480p">{RESOLUTION_PRESETS['480p'].label}</option>
            <option value="720p">{RESOLUTION_PRESETS['720p'].label}</option>
            <option value="1080p">{RESOLUTION_PRESETS['1080p'].label}</option>
            <option value="custom">自定义</option>
          </select>
        </div>

        <div className="field__row" style={{ marginBottom: 16 }}>
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label htmlFor="res-w">宽度</label>
            <input
              id="res-w"
              type="number"
              min={2}
              step={2}
              value={width}
              disabled={preset !== 'custom'}
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label htmlFor="res-h">高度{fixedWidth ? '（自动）' : ''}</label>
            <input
              id="res-h"
              type="number"
              min={2}
              step={2}
              value={height}
              disabled={preset !== 'custom' || fixedWidth}
              onChange={(e) => setHeight(Number(e.target.value))}
            />
          </div>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={fixedWidth}
            onChange={(e) => setFixedWidth(e.target.checked)}
          />
          固定宽度，高度按原视频比例调整（默认）
        </label>

        <label className="checkbox" style={{ marginTop: 10 }}>
          <input
            type="checkbox"
            checked={useGpu}
            disabled={!gpu?.recommendGpu}
            onChange={(e) => setUseGpu(e.target.checked)}
          />
          使用 GPU 加速编码
          {gpu?.recommendGpu
            ? `（${gpu.preferredEncoder}）`
            : '（当前不可用，将使用 CPU）'}
        </label>

        <label className="checkbox" style={{ marginTop: 10 }}>
          <input
            type="checkbox"
            checked={enableMaxSize}
            onChange={(e) => setEnableMaxSize(e.target.checked)}
          />
          限制输出最大体积
        </label>

        {enableMaxSize ? (
          <div className="field" style={{ marginTop: 10, maxWidth: 240 }}>
            <label htmlFor="res-max-size">最大体积（MB）</label>
            <input
              id="res-max-size"
              type="number"
              min={1}
              step={1}
              value={maxSizeMB}
              onChange={(e) => setMaxSizeMB(Number(e.target.value))}
            />
            <p className="field-hint">改分辨率完成后若仍超过该体积，将按目标码率二次压缩。</p>
          </div>
        ) : null}

        {previewSize ? (
          <p className="field-hint" style={{ marginTop: 8 }}>
            预览首个视频输出尺寸：{previewSize.width}×{previewSize.height}
          </p>
        ) : null}

        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="res-outdir">输出目录（可选，默认与各源文件同目录）</label>
          <div className="field__row">
            <input
              id="res-outdir"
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在处理…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量处理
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="处理结果">
            {results.map((r) => (
              <li key={r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(r.inputPath)}</div>
                  <div className="file-list__meta">
                    {r.ok
                      ? `成功 → ${baseName(r.outputPath || '')}${
                          r.sizeAfter
                            ? ` · ${(r.sizeAfter / (1024 * 1024)).toFixed(2)} MB`
                            : ''
                        }${r.compressed ? ' · 已二次压缩' : ''}`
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
