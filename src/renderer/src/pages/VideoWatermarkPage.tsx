import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { FileDropZone } from '../components/FileDropZone'
import { useOutputDir } from '../hooks/useOutputDir'
import { recordBatchHistory } from '../hooks/useRecordHistory'
import { baseName, formatMB } from '../utils/filePaths'
import type {
  BatchItemResult,
  VideoInfo,
  VideoWatermarkKind,
  WatermarkPosition
} from '../../../shared/types'
import '../styles/components.css'

interface FileEntry {
  path: string
  info: VideoInfo | null
  error?: string
}

const POSITIONS: Array<{ value: WatermarkPosition; label: string }> = [
  { value: 'tl', label: '左上' },
  { value: 'tc', label: '中上' },
  { value: 'tr', label: '右上' },
  { value: 'ml', label: '左中' },
  { value: 'mc', label: '正中' },
  { value: 'mr', label: '右中' },
  { value: 'bl', label: '左下' },
  { value: 'bc', label: '中下' },
  { value: 'br', label: '右下' }
]

export function VideoWatermarkPage(): React.JSX.Element {
  const [files, setFiles] = useState<FileEntry[]>([])
  const { outputDir, pickOutputDir, clearOutputDir } = useOutputDir()
  const [kind, setKind] = useState<VideoWatermarkKind>('text')
  const [text, setText] = useState('万媒')
  const [fontSize, setFontSize] = useState(36)
  const [color, setColor] = useState('#FFFFFF')
  const [imagePath, setImagePath] = useState('')
  const [scalePercent, setScalePercent] = useState(20)
  const [position, setPosition] = useState<WatermarkPosition>('br')
  const [opacity, setOpacity] = useState(0.7)
  const [margin, setMargin] = useState(16)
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
        setMessage({ type: 'err', text: p.message || '加水印失败' })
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
    if (kind === 'text') return Boolean(text.trim())
    return Boolean(imagePath)
  }, [files, running, kind, text, imagePath])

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
          outputPath: await window.wanmeiAPI.defaultVideoWatermarkPath(
            file.path,
            outputDir || undefined
          )
        })
      }
      const batch = await window.wanmeiAPI.videoWatermarkBatch({
        items,
        kind,
        text: kind === 'text' ? text : undefined,
        fontSize: kind === 'text' ? fontSize : undefined,
        color: kind === 'text' ? color : undefined,
        imagePath: kind === 'image' ? imagePath : undefined,
        scalePercent: kind === 'image' ? scalePercent : undefined,
        position,
        opacity,
        margin
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      await recordBatchHistory({
        tool: '/video/watermark',
        label: '视频水印',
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
        title="视频水印"
        description="批量为视频添加文字或 Logo 贴图水印，可调位置、透明度与边距。"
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
          <label htmlFor="vwm-kind">水印类型</label>
          <select
            id="vwm-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as VideoWatermarkKind)}
          >
            <option value="text">文字水印</option>
            <option value="image">Logo / 贴图</option>
          </select>
        </div>

        {kind === 'text' ? (
          <>
            <div className="field">
              <label htmlFor="vwm-text">水印文字</label>
              <input
                id="vwm-text"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入水印内容"
              />
            </div>
            <div className="field__row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div className="field" style={{ maxWidth: 140, margin: 0 }}>
                <label htmlFor="vwm-size">字号</label>
                <input
                  id="vwm-size"
                  type="number"
                  min={12}
                  max={200}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                />
              </div>
              <div className="field" style={{ maxWidth: 140, margin: 0 }}>
                <label htmlFor="vwm-color">颜色</label>
                <input
                  id="vwm-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="field">
              <label>Logo 图片</label>
              <div className="field__row">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() =>
                    void window.wanmeiAPI.openImageDialog().then((p) => p && setImagePath(p))
                  }
                >
                  选择图片
                </button>
                <span className="field-hint">{imagePath ? baseName(imagePath) : '未选择'}</span>
              </div>
            </div>
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="vwm-scale">相对宽度（%）</label>
              <input
                id="vwm-scale"
                type="number"
                min={5}
                max={80}
                value={scalePercent}
                onChange={(e) => setScalePercent(Number(e.target.value))}
              />
            </div>
          </>
        )}

        <div className="field__row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 180, margin: 0 }}>
            <label htmlFor="vwm-pos">位置</label>
            <select
              id="vwm-pos"
              value={position}
              onChange={(e) => setPosition(e.target.value as WatermarkPosition)}
            >
              {POSITIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ maxWidth: 160, margin: 0 }}>
            <label htmlFor="vwm-op">透明度（0–1）</label>
            <input
              id="vwm-op"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ maxWidth: 140, margin: 0 }}>
            <label htmlFor="vwm-margin">边距</label>
            <input
              id="vwm-margin"
              type="number"
              min={0}
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="vwm-outdir">输出目录（可选）</label>
          <div className="field__row">
            <input id="vwm-outdir" type="text" value={outputDir} readOnly placeholder="未指定则输出到源文件旁" />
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

        {running ? <ProgressBar value={progress} label={progressLabel || '正在加水印…'} /> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!canStart} onClick={() => void start()}>
            开始批量加水印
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
