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

export function AudioMergePage(): React.JSX.Element {
  const [files, setFiles] = useState<AudioFileEntry[]>([])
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
        setMessage({ type: 'err', text: p.message || '合并失败' })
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

  
  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    setFiles(await loadAudioEntries(paths))
  }

  async function pickInputs(): Promise<void> {
    await loadPaths(await window.wanmeiAPI.openAudiosDialog())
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
      const outputPath = await window.wanmeiAPI.defaultAudioMergePath(
        valid,
        format,
        outputDir || undefined
      )
      const batch = await window.wanmeiAPI.audioMerge({
        inputPaths: valid,
        outputPath,
        format,
        bitrateKbps
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/merge',
        label: '音频合并',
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
      <PageHeader title="音频合并" description="按列表顺序拼接多段音频。可上下调整顺序。" />
      <section className="panel">
        <FileDropZone
          label="输入音频（至少 2 个）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p: string[]) => void loadPaths(p)}
        />
        {files.length > 0 ? (
          <ul className="file-list">
            {files.map((f, i) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    {i + 1}. {baseName(f.path)}
                  </div>
                  <div className="file-list__meta">
                    {f.info ? audioMeta(f.info) : f.error || '无法读取'}
                  </div>
                </div>
                <div className="field__row" style={{ gap: 4 }}>
                  <button type="button" className="btn btn--ghost" disabled={running || i === 0} onClick={() => move(i, -1)}>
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
                    onClick={() => setFiles((p) => p.filter((x) => x.path !== f.path))}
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
            <label htmlFor="a-merge-fmt">输出格式</label>
            <select
              id="a-merge-fmt"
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
          <div className="field" style={{ maxWidth: 140, margin: 0 }}>
            <label htmlFor="a-merge-br">码率 (kbps)</label>
            <input
              id="a-merge-br"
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
            <input type="text" value={outputDir} readOnly placeholder="默认输出到首个文件同目录" />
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
        {running ? <ProgressBar value={progress} label={progressLabel || '正在合并…'} /> : null}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始合并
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
              <li key={r.inputPath + (r.outputPath || '')} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{r.outputPath ? baseName(r.outputPath) : '合并结果'}</div>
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
