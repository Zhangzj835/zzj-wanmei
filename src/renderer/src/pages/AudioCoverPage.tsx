import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { AudioCoverMode, BatchItemResult } from '../../../shared/types'
import {
  type AudioFileEntry,
  audioMeta,
  baseName,
  formatMB,
  loadAudioEntries
} from './audioUi'
import '../styles/components.css'

export function AudioCoverPage(): React.JSX.Element {
  const [files, setFiles] = useState<AudioFileEntry[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [mode, setMode] = useState<AudioCoverMode>('embed')
  const [coverImagePath, setCoverImagePath] = useState('')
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
        setMessage({ type: 'err', text: p.message || '处理失败' })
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
    if (mode === 'embed' && !coverImagePath) return false
    return true
  }, [files, running, mode, coverImagePath])

  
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
          outputPath: await window.wanmeiAPI.defaultAudioCoverPath(
            file.path,
            mode,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.audioCoverBatch({
        items,
        mode,
        coverImagePath: mode === 'embed' ? coverImagePath : undefined
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/cover',
        label: '专辑封面',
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
        title="专辑封面"
        description="嵌入、导出或清除音频封面图。不同容器兼容性可能不同。"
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
                    {f.info
                      ? `${audioMeta(f.info)} · ${f.info.hasCover ? '有封面' : '无封面'}`
                      : f.error || '无法读取'}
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
          <label htmlFor="a-cover-mode">操作</label>
          <select
            id="a-cover-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as AudioCoverMode)}
          >
            <option value="embed">嵌入封面</option>
            <option value="export">导出封面</option>
            <option value="clear">清除封面</option>
          </select>
        </div>
        {mode === 'embed' ? (
          <div className="field">
            <label>封面图片</label>
            <div className="field__row">
              <input
                type="text"
                value={coverImagePath ? baseName(coverImagePath) : ''}
                readOnly
                placeholder="选择 JPG/PNG"
              />
              <button
                type="button"
                className="btn btn--secondary"
                onClick={async () => {
                  const path = await window.wanmeiAPI.openImageDialog()
                  if (path) setCoverImagePath(path)
                }}
              >
                选择图片
              </button>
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
