import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { BatchItemResult } from '../../../shared/types'
import {
  type AudioFileEntry,
  audioMeta,
  baseName,
  formatDuration,
  formatMB,
  loadAudioEntries
} from './audioUi'
import '../styles/components.css'

export function AudioTrimPage(): React.JSX.Element {
  const [files, setFiles] = useState<AudioFileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [startSec, setStartSec] = useState(0)
  const [endSec, setEndSec] = useState(30)
  const [precise, setPrecise] = useState(true)
  const [fadeInSec, setFadeInSec] = useState(0)
  const [fadeOutSec, setFadeOutSec] = useState(0)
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
        setMessage({ type: 'err', text: p.message || '截取失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const maxDuration = useMemo(
    () => Math.max(0, ...files.map((f) => f.info?.duration || 0)),
    [files]
  )
  const canStart = useMemo(
    () => files.some((f) => f.info) && endSec > startSec && !running,
    [files, startSec, endSec, running]
  )

  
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
    const valid = files.filter((f) => f.info)
    setRunning(true)
    setProgress(0)
    setMessage(null)
    setResults([])
    const startedAt = Date.now()
    try {
      const items = []
      for (const file of valid) {
        items.push({
          inputPath: file.path,
          outputPath: await window.wanmeiAPI.defaultAudioTrimPath(file.path, outputDir || undefined)
        })
      }
      const batch = await window.wanmeiAPI.audioTrimBatch({
        items,
        startSec,
        endSec,
        precise,
        fadeInSec: fadeInSec || undefined,
        fadeOutSec: fadeOutSec || undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/trim',
        label: '音频截取',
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
        title="音频截取"
        description="按起止时间批量截取。默认精确重编码；可加淡入淡出。"
      />
      <section className="panel">
        <FileDropZone
          label="输入音频（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void pickInputs()}
          onPaths={(p: string[]) => void loadPaths(p)}
        />
        {files.length > 0 ? (
          <ul className="file-list">
            {files.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info ? audioMeta(f.info) : f.error || '无法读取'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={running}
                  onClick={() => setFiles((p) => p.filter((x) => x.path !== f.path))}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 140, margin: 0 }}>
            <label htmlFor="a-trim-s">开始（秒）</label>
            <input
              id="a-trim-s"
              type="number"
              min={0}
              step={0.1}
              value={startSec}
              onChange={(e) => setStartSec(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 140, margin: 0 }}>
            <label htmlFor="a-trim-e">结束（秒）{maxDuration ? ` / ${formatDuration(maxDuration)}` : ''}</label>
            <input
              id="a-trim-e"
              type="number"
              min={0}
              step={0.1}
              value={endSec}
              onChange={(e) => setEndSec(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 120, margin: 0 }}>
            <label htmlFor="a-fade-in">淡入（秒）</label>
            <input
              id="a-fade-in"
              type="number"
              min={0}
              step={0.1}
              value={fadeInSec}
              onChange={(e) => setFadeInSec(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 120, margin: 0 }}>
            <label htmlFor="a-fade-out">淡出（秒）</label>
            <input
              id="a-fade-out"
              type="number"
              min={0}
              step={0.1}
              value={fadeOutSec}
              onChange={(e) => setFadeOutSec(Number(e.target.value))}
            />
          </div>
        </div>
        <label className="field-hint" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={precise} onChange={(e) => setPrecise(e.target.checked)} />
          精确裁切（重编码；开启淡入淡出时强制开启）
        </label>
        <div className="field">
          <label>输出目录（可选）</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="未指定则输出到源文件旁" />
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
        {running ? <ProgressBar value={progress} label={progressLabel || '正在截取…'} /> : null}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量截取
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
