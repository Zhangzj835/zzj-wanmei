import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { AudioEqPreset, BatchItemResult } from '../../../shared/types'
import {
  type AudioFileEntry,
  audioMeta,
  baseName,
  formatMB,
  loadAudioEntries
} from './audioUi'
import '../styles/components.css'

export function AudioEqPage(): React.JSX.Element {
  const [files, setFiles] = useState<AudioFileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [preset, setPreset] = useState<AudioEqPreset>('voice')
  const [bassDb, setBassDb] = useState(0)
  const [midDb, setMidDb] = useState(0)
  const [trebleDb, setTrebleDb] = useState(0)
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
        setMessage({ type: 'err', text: p.message || '均衡失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(() => files.some((f) => f.info) && !running, [files, running])

  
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
          outputPath: await window.wanmeiAPI.defaultAudioEqPath(file.path, outputDir || undefined)
        })
      }
      const batch = await window.wanmeiAPI.audioEqBatch({
        items,
        preset,
        bassDb: preset === 'custom' ? bassDb : undefined,
        midDb: preset === 'custom' ? midDb : undefined,
        trebleDb: preset === 'custom' ? trebleDb : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/eq',
        label: '均衡器',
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
        title="均衡器"
        description="人声增强 / 低音增强 / 播客清晰预设，或自定义低中高三段增益。"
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
        <div className="field" style={{ maxWidth: 240 }}>
          <label htmlFor="a-eq-preset">预设</label>
          <select
            id="a-eq-preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as AudioEqPreset)}
          >
            <option value="voice">人声增强</option>
            <option value="bass">低音增强</option>
            <option value="podcast">播客清晰</option>
            <option value="flat">原样（旁路）</option>
            <option value="custom">自定义</option>
          </select>
        </div>
        {preset === 'custom' ? (
          <div className="field__row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <div className="field" style={{ maxWidth: 120, margin: 0 }}>
              <label>低频 dB</label>
              <input type="number" step={0.5} value={bassDb} onChange={(e) => setBassDb(Number(e.target.value))} />
            </div>
            <div className="field" style={{ maxWidth: 120, margin: 0 }}>
              <label>中频 dB</label>
              <input type="number" step={0.5} value={midDb} onChange={(e) => setMidDb(Number(e.target.value))} />
            </div>
            <div className="field" style={{ maxWidth: 120, margin: 0 }}>
              <label>高频 dB</label>
              <input
                type="number"
                step={0.5}
                value={trebleDb}
                onChange={(e) => setTrebleDb(Number(e.target.value))}
              />
            </div>
          </div>
        ) : null}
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
        {running ? <ProgressBar value={progress} label={progressLabel || '正在处理…'} /> : null}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始处理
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
