import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { loadVideoEntries } from '../utils/loadMediaEntries'
import type {
  BatchItemResult,
  CloneMode,
  GpuCapabilities,
  VideoInfo
} from '../../../shared/types'
import { recommendDropFrameCount } from '../../../shared/types'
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
  const [mode, setMode] = useState<CloneMode>('metadata')
  const [dropFrameCount, setDropFrameCount] = useState(5)
  const [useGpu, setUseGpu] = useState(true)
  const [gpu, setGpu] = useState<GpuCapabilities | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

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
        setMessage({ type: 'err', text: p.message || '克隆失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const recommend = useMemo(() => {
    const counts = files
      .map((f) => f.info?.frameCount ?? 0)
      .filter((n) => n > 0)
    if (!counts.length) return recommendDropFrameCount(0)
    const avg = Math.round(counts.reduce((a, b) => a + b, 0) / counts.length)
    return recommendDropFrameCount(avg)
  }, [files])

  const frameSummary = useMemo(() => {
    const infos = files.map((f) => f.info).filter((i): i is VideoInfo => Boolean(i))
    if (!infos.length) return null
    const min = Math.min(...infos.map((i) => i.frameCount))
    const max = Math.max(...infos.map((i) => i.frameCount))
    return { min, max, count: infos.length }
  }, [files])

  const canStart = useMemo(() => {
    if (!files.some((f) => f.info) || running) return false
    if (mode === 'dropFrames') return dropFrameCount >= 1
    return true
  }, [files, running, mode, dropFrameCount])

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries = await loadVideoEntries(paths)
    setFiles(entries)
    const counts = entries
      .map((f) => f.info?.frameCount ?? 0)
      .filter((n) => n > 0)
    if (counts.length) {
      const avg = Math.round(counts.reduce((a, b) => a + b, 0) / counts.length)
      setDropFrameCount(recommendDropFrameCount(avg))
    }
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

  function applyRecommend(): void {
    setDropFrameCount(recommend)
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
        const outputPath = await window.wanmeiAPI.defaultClonePath(
          file.path,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }

      const batch = await window.wanmeiAPI.cloneBatch({
        items,
        mode,
        dropFrameCount: mode === 'dropFrames' ? dropFrameCount : undefined,
        useGpu: mode === 'dropFrames' ? useGpu : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/clone',
        label: '克隆视频',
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
        title="克隆视频"
        description="支持批量克隆。可选「修改元数据」流复制，或「抽帧」均匀丢弃若干帧并重编码；完成后展示每个文件的 MD5 对比。"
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
          <ul className="file-list" aria-label="待克隆文件">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.width}×${f.info.height} · ${(f.info.size / (1024 * 1024)).toFixed(2)} MB · ${f.info.frameCount || '?'} 帧${f.info.fps ? ` · ${f.info.fps} fps` : ''}`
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
          <label htmlFor="clone-mode">克隆类型</label>
          <select
            id="clone-mode"
            value={mode}
            disabled={running}
            onChange={(e) => setMode(e.target.value as CloneMode)}
          >
            <option value="metadata">修改元数据</option>
            <option value="dropFrames">抽帧</option>
          </select>
          <p className="field-hint">
            {mode === 'metadata'
              ? '改写元数据并流复制，速度快，画面与音轨不变。'
              : '沿时间轴均匀丢弃指定数量的帧并重编码，画面几乎不变但文件内容不同。'}
          </p>
        </div>

        {mode === 'dropFrames' ? (
          <>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="clone-drop-count">抽帧数量</label>
              <div className="field__row">
                <input
                  id="clone-drop-count"
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={dropFrameCount}
                  disabled={running}
                  onChange={(e) => setDropFrameCount(Math.max(1, Number(e.target.value) || 1))}
                />
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={running}
                  onClick={applyRecommend}
                >
                  应用推荐
                </button>
              </div>
              <p className="field-hint">
                推荐抽取 {recommend} 帧
                {frameSummary
                  ? frameSummary.min === frameSummary.max
                    ? `（基于 ${frameSummary.min} 总帧）`
                    : `（基于所选视频约 ${frameSummary.min}–${frameSummary.max} 总帧）`
                  : '（选择视频后按总帧数估算）'}
                。处理时会对每个文件自动限制在「总帧数 − 1」以内。
              </p>
            </div>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={useGpu}
                disabled={running || !gpu?.recommendGpu}
                onChange={(e) => setUseGpu(e.target.checked)}
              />
              使用 GPU 加速编码
              {gpu?.recommendGpu
                ? `（${gpu.preferredEncoder}）`
                : '（当前不可用，将使用 CPU）'}
            </label>
          </>
        ) : null}

        <div className="field" style={{ marginTop: mode === 'dropFrames' ? 16 : 0 }}>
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
