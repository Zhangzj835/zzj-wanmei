import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { AudioFileFormat, AudioInfo, BatchItemResult } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: AudioInfo | null
  error?: string
}

function baseName(p: string): string {
  return p.replace(/^.*[/\\]/, '')
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function AudioConvertPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [format, setFormat] = useState<AudioFileFormat>('mp3')
  const [bitrateKbps, setBitrateKbps] = useState(192)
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
        setMessage({ type: 'err', text: p.message || '转换失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(() => files.some((f) => f.info) && !running, [files, running])
  const lossy = format === 'mp3' || format === 'm4a' || format === 'ogg'

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries: FileEntry[] = []
    for (const path of paths) {
      try {
        entries.push({ path, info: await window.wanmeiAPI.probeAudio(path) })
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
    const paths = await window.wanmeiAPI.openAudiosDialog()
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
        const outputPath = await window.wanmeiAPI.defaultAudioConvertPath(
          file.path,
          format,
          outputDir || undefined
        )
        items.push({ inputPath: file.path, outputPath })
      }
      const batch = await window.wanmeiAPI.audioConvertBatch({
        items,
        format,
        bitrateKbps: lossy ? bitrateKbps : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/convert',
        label: '音频格式转换',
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
        title="音频格式转换"
        description="批量转换音频格式（MP3 / M4A / WAV / FLAC / OGG）。"
      />
      <section className="panel">
        <FileDropZone
          label="输入音频（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p) => void loadPaths(p)}
        />

        {files.length > 0 ? (
          <ul className="file-list" aria-label="待转换音频">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${f.info.codec} · ${formatDuration(f.info.duration)} · ${formatMB(f.info.size)}`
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

        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 200, margin: 0 }}>
            <label htmlFor="audio-convert-format">目标格式</label>
            <select
              id="audio-convert-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as AudioFileFormat)}
            >
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
              <option value="wav">WAV</option>
              <option value="flac">FLAC</option>
              <option value="ogg">OGG</option>
            </select>
          </div>
          {lossy ? (
            <div className="field" style={{ maxWidth: 160, margin: 0 }}>
              <label htmlFor="audio-convert-br">码率 (kbps)</label>
              <input
                id="audio-convert-br"
                type="number"
                min={64}
                max={320}
                value={bitrateKbps}
                onChange={(e) => setBitrateKbps(Number(e.target.value))}
              />
            </div>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="audio-convert-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input
              id="audio-convert-outdir"
              type="text"
              value={outputDir}
              readOnly
              placeholder="未指定则输出到源文件旁"
            />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={async () => {
                const dir = await window.wanmeiAPI.openDirectoryDialog()
                if (dir) setOutputDir(dir)
              }}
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在转换…'} /> : null}

        <div className="actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canStart}
            onClick={() => void start()}
          >
            开始批量转换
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
          <ul className="file-list" style={{ marginTop: 16 }} aria-label="转换结果">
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
