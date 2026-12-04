import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { AudioFileFormat, BatchItemResult } from '../../../shared/types'
import {
  type AudioFileEntry,
  audioMeta,
  baseName,
  formatMB,
  loadAudioEntries
} from './audioUi'
import '../styles/components.css'

interface MixTrackEntry extends AudioFileEntry {
  volume: number
  delaySec: number
}

export function AudioMixPage(): React.JSX.Element {
  const [tracks, setTracks] = useState<MixTrackEntry[]>([])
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
        setProgressLabel(`第 ${p.currentIndex}/${p.total} 个${p.currentFile ? `：${p.currentFile}` : ''}`)
      }
      if (p.status === 'error') {
        setMessage({ type: 'err', text: p.message || '混音失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(
    () => tracks.filter((t) => t.info).length >= 2 && !running,
    [tracks, running]
  )

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    const entries = await loadAudioEntries(paths)
    setTracks(
      entries.map((e) => ({
        ...e,
        volume: 1,
        delaySec: 0
      }))
    )
  }

  async function pickInputs(): Promise<void> {
    await loadPaths(await window.wanmeiAPI.openAudiosDialog())
  }

  async function start(): Promise<void> {
    if (!canStart) return
    const valid = tracks.filter((t) => t.info)
    setRunning(true)
    setProgress(0)
    setMessage(null)
    setResults([])
    const startedAt = Date.now()
    try {
      const paths = valid.map((t) => t.path)
      const outputPath = await window.wanmeiAPI.defaultAudioMixPath(
        paths,
        format,
        outputDir || undefined
      )
      const batch = await window.wanmeiAPI.audioMix({
        tracks: valid.map((t) => ({
          path: t.path,
          volume: t.volume,
          delaySec: t.delaySec
        })),
        outputPath,
        format,
        bitrateKbps
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/mix',
        label: '多轨混音',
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
        title="多轨混音"
        description="叠加多段音频，可为每轨设置音量与起始延迟。非时间线 DAW。"
      />
      <section className="panel">
        <FileDropZone
          label="音轨（至少 2 个）"
          count={tracks.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p) => void loadPaths(p)}
        />
        {tracks.length > 0 ? (
          <ul className="file-list">
            {tracks.map((t, i) => (
              <li key={t.path} className="file-list__item" style={{ flexWrap: 'wrap' }}>
                <div className="file-list__main" style={{ minWidth: 200 }}>
                  <div className="file-list__name">
                    {i + 1}. {baseName(t.path)}
                  </div>
                  <div className="file-list__meta">
                    {t.info ? audioMeta(t.info) : t.error || '无法读取'}
                  </div>
                </div>
                <div className="field__row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <label className="field-hint">
                    音量
                    <input
                      type="number"
                      min={0}
                      max={4}
                      step={0.1}
                      style={{ width: 72, marginLeft: 6 }}
                      value={t.volume}
                      disabled={running}
                      onChange={(e) => {
                        const volume = Number(e.target.value)
                        setTracks((prev) =>
                          prev.map((x) => (x.path === t.path ? { ...x, volume } : x))
                        )
                      }}
                    />
                  </label>
                  <label className="field-hint">
                    延迟秒
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      style={{ width: 72, marginLeft: 6 }}
                      value={t.delaySec}
                      disabled={running}
                      onChange={(e) => {
                        const delaySec = Number(e.target.value)
                        setTracks((prev) =>
                          prev.map((x) => (x.path === t.path ? { ...x, delaySec } : x))
                        )
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={running}
                    onClick={() => setTracks((p) => p.filter((x) => x.path !== t.path))}
                  >
                    移除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 180, margin: 0 }}>
            <label>输出格式</label>
            <select value={format} onChange={(e) => setFormat(e.target.value as AudioFileFormat)}>
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
              <option value="wav">WAV</option>
              <option value="ogg">OGG</option>
            </select>
          </div>
          <div className="field" style={{ maxWidth: 140, margin: 0 }}>
            <label>码率 (kbps)</label>
            <input
              type="number"
              min={64}
              max={320}
              value={bitrateKbps}
              onChange={(e) => setBitrateKbps(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="field">
          <label>输出目录（可选）</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="默认输出到首轨同目录" />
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
          </div>
        </div>
        {running ? <ProgressBar value={progress} label={progressLabel || '正在混音…'} /> : null}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始混音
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
              <li key={r.outputPath || r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    {r.outputPath ? baseName(r.outputPath) : '混音结果'}
                  </div>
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
