import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import type { AudioReplaceAlign, BatchItemResult, VideoInfo } from '../../../shared/types'
import { baseName, formatDuration, formatMB } from './audioUi'
import '../styles/components.css'

interface VideoEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

export function AudioReplaceTrackPage(): React.JSX.Element {
  const [videos, setVideos] = useState<VideoEntry[]>([])
  const [audioPath, setAudioPath] = useState('')
  const [audioMetaText, setAudioMetaText] = useState('')
  const [outputDir, setOutputDir] = useState('')
  const [align, setAlign] = useState<AudioReplaceAlign>('shortest')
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
        setMessage({ type: 'err', text: p.message || '替换失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canStart = useMemo(
    () => videos.some((v) => v.info) && Boolean(audioPath) && !running,
    [videos, audioPath, running]
  )

  async function loadVideoPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    const entries: VideoEntry[] = []
    for (const path of paths) {
      try {
        entries.push({ path, info: await window.wanmeiAPI.probeVideo(path) })
      } catch (err) {
        entries.push({
          path,
          info: null,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }
    setVideos(entries)
  }

  async function pickVideos(): Promise<void> {
    await loadVideoPaths(await window.wanmeiAPI.openVideosDialog())
  }

  async function start(): Promise<void> {
    if (!canStart) return
    const valid = videos.filter((v) => v.info)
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
          outputPath: await window.wanmeiAPI.defaultAudioReplaceTrackPath(
            file.path,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.audioReplaceTrackBatch({
        items,
        audioPath,
        align
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/audio/replace-track',
        label: '替换视频音轨',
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
        title="替换视频音轨"
        description="用一条外部音频替换视频声音，画面尽量流复制。可批量对多个视频使用同一音频。"
      />
      <section className="panel">
        <FileDropZone
          label="视频（可多选）"
          count={videos.length}
          disabled={running}
          pickLabel="选择视频"
          onPick={() => void pickVideos()}
          onPaths={(p) => void loadVideoPaths(p)}
        />
        {videos.length > 0 ? (
          <ul className="file-list">
            {videos.map((f) => (
              <li key={f.path} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">{baseName(f.path)}</div>
                  <div className="file-list__meta">
                    {f.info
                      ? `${formatDuration(f.info.duration)} · ${formatMB(f.info.size)}`
                      : f.error || '无法读取'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={running}
                  onClick={() => setVideos((p) => p.filter((x) => x.path !== f.path))}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="field">
          <label>替换音频</label>
          <div className="field__row">
            <input type="text" value={audioPath ? `${baseName(audioPath)}${audioMetaText ? ` · ${audioMetaText}` : ''}` : ''} readOnly placeholder="选择一条音频" />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={async () => {
                const path = await window.wanmeiAPI.openAudioDialog()
                if (!path) return
                setAudioPath(path)
                try {
                  const info = await window.wanmeiAPI.probeAudio(path)
                  setAudioMetaText(formatDuration(info.duration))
                } catch {
                  setAudioMetaText('')
                }
              }}
            >
              选择音频
            </button>
          </div>
        </div>
        <div className="field" style={{ maxWidth: 280 }}>
          <label htmlFor="a-align">时长对齐</label>
          <select
            id="a-align"
            value={align}
            onChange={(e) => setAlign(e.target.value as AudioReplaceAlign)}
          >
            <option value="shortest">截断到较短一方</option>
            <option value="loop">循环音频铺满视频</option>
            <option value="pad">音频不足时静音补齐</option>
          </select>
        </div>
        <div className="field">
          <label>输出目录（可选）</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="未指定则输出到源视频旁" />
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
        {running ? <ProgressBar value={progress} label={progressLabel || '正在替换…'} /> : null}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始替换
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
