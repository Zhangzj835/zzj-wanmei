import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { useOutputDir } from '../hooks/useOutputDir'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { baseName, formatMB } from '../utils/filePaths'
import type { BatchItemResult, VideoInfo, VideoRotateAngle } from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

export function VideoRotatePage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const { outputDir, pickOutputDir, clearOutputDir } = useOutputDir()
  const [angle, setAngle] = useState<VideoRotateAngle>(90)
  const [flipHorizontal, setFlipHorizontal] = useState(false)
  const [flipVertical, setFlipVertical] = useState(false)
  const [fixOrientation, setFixOrientation] = useState(true)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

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
        setMessage({ type: 'err', text: p.message || '旋转失败' })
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
    return angle !== 0 || flipHorizontal || flipVertical || fixOrientation
  }, [files, running, angle, flipHorizontal, flipVertical, fixOrientation])

  async function loadPaths(paths: string[]): Promise<void> {
    if (!paths.length) return
    setMessage(null)
    setResults([])
    const entries: FileEntry[] = []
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
    setFiles(entries)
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
          outputPath: await window.wanmeiAPI.defaultVideoRotatePath(
            file.path,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.videoRotateBatch({
        items,
        angle,
        flipHorizontal,
        flipVertical,
        fixOrientation
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/rotate',
        label: '旋转 / 翻转',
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
        title="旋转 / 翻转"
        description="旋转或翻转视频画面；可按元数据摆正竖屏视频并清除旋转标签。"
      />
      <section className="panel">
        <FileDropZone
          label="输入视频（可多选）"
          count={files.length}
          disabled={running}
          onPick={() => void window.wanmeiAPI.openVideosDialog().then((p) => loadPaths(p))}
          onPaths={(p) => void loadPaths(p)}
        />
        {files.length > 0 ? (
          <ul className="file-list">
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
          <label htmlFor="vrot-angle">旋转角度</label>
          <select
            id="vrot-angle"
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value) as VideoRotateAngle)}
          >
            <option value={0}>不旋转（仅翻转 / 摆正）</option>
            <option value={90}>顺时针 90°</option>
            <option value={180}>180°</option>
            <option value={270}>顺时针 270°</option>
          </select>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={flipHorizontal}
            onChange={(e) => setFlipHorizontal(e.target.checked)}
          />
          水平翻转
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={flipVertical}
            onChange={(e) => setFlipVertical(e.target.checked)}
          />
          垂直翻转
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={fixOrientation}
            onChange={(e) => setFixOrientation(e.target.checked)}
          />
          按元数据摆正并清除旋转标签
        </label>

        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="vrot-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input id="vrot-outdir" type="text" value={outputDir} readOnly placeholder="未指定则输出到源文件旁" />
            <button type="button" className="btn btn--secondary" onClick={() => void pickOutputDir()}>
              选择目录
            </button>
            {outputDir ? (
              <button type="button" className="btn btn--ghost" onClick={clearOutputDir}>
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
                    {r.ok ? `输出 ${formatMB(r.sizeAfter || 0)}` : `失败：${r.error}`}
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
