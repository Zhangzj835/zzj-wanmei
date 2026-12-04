import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { TaskHistoryEntry } from '../../../shared/types'
import { baseName } from '../utils/filePaths'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import '../styles/components.css'

export function AiDewatermarkPage(): React.JSX.Element {
  const [inputPath, setInputPath] = useState<string | null>(null)
  const [outputDir, setOutputDir] = useState('')
  const [x, setX] = useState(10)
  const [y, setY] = useState(10)
  const [width, setWidth] = useState(120)
  const [height, setHeight] = useState(40)
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onAiJobProgress((job) => {
      setJobId(job.id)
      setPercent(job.percent)
    })
  }, [])

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    if (typeof input.inputPath === 'string') setInputPath(input.inputPath)
    const region = input.region
    if (region && typeof region === 'object') {
      const r = region as Record<string, unknown>
      if (typeof r.x === 'number') setX(r.x)
      if (typeof r.y === 'number') setY(r.y)
      if (typeof r.width === 'number') setWidth(r.width)
      if (typeof r.height === 'number') setHeight(r.height)
    }
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  async function pickMedia(): Promise<void> {
    const videos = await window.wanmeiAPI.openVideosDialog()
    if (videos[0]) {
      setInputPath(videos[0])
      return
    }
    const images = await window.wanmeiAPI.openImagesDialog()
    if (images[0]) setInputPath(images[0])
  }

  async function run(): Promise<void> {
    if (!inputPath) {
      setMessage({ type: 'err', text: '请先选择图片或视频' })
      return
    }
    setBusy(true)
    setMessage(null)
    setOutputPath(null)
    setPercent(0)
    try {
      const out = await window.wanmeiAPI.aiDefaultDewatermarkPath(
        inputPath,
        outputDir || undefined
      )
      const result = await window.wanmeiAPI.aiRemoveWatermark({
        inputPath,
        outputPath: out,
        region: { x, y, width, height }
      })
      setOutputPath(result.outputPath)
      setMessage({ type: 'ok', text: `已完成（${result.method}）` })
      setPercent(100)
      setHistoryKey((k) => k + 1)
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
      setHistoryKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="去水印"
        description="框选矩形区域，使用本地 FFmpeg delogo 去除固定水印/台标。请仅处理您有权编辑的素材。"
      />
      <section className="panel">
        <div className="field">
          <label>输入文件</label>
          <div className="field__row">
            <input
              type="text"
              readOnly
              value={inputPath ? baseName(inputPath) : ''}
              placeholder="选择图片或视频"
            />
            <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => void pickMedia()}>
              选择文件
            </button>
          </div>
        </div>
        <div className="field__row">
          <div className="field">
            <label htmlFor="dw-x">X</label>
            <input id="dw-x" type="number" min={0} value={x} onChange={(e) => setX(Number(e.target.value) || 0)} disabled={busy} />
          </div>
          <div className="field">
            <label htmlFor="dw-y">Y</label>
            <input id="dw-y" type="number" min={0} value={y} onChange={(e) => setY(Number(e.target.value) || 0)} disabled={busy} />
          </div>
          <div className="field">
            <label htmlFor="dw-w">宽</label>
            <input id="dw-w" type="number" min={2} value={width} onChange={(e) => setWidth(Number(e.target.value) || 2)} disabled={busy} />
          </div>
          <div className="field">
            <label htmlFor="dw-h">高</label>
            <input id="dw-h" type="number" min={2} value={height} onChange={(e) => setHeight(Number(e.target.value) || 2)} disabled={busy} />
          </div>
        </div>
        <p className="field-hint">坐标原点为画面左上角，单位像素。</p>
        <div className="field">
          <label>输出目录</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="默认与源文件同目录" />
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() =>
                void window.wanmeiAPI.openDirectoryDialog().then((d) => d && setOutputDir(d))
              }
            >
              选择
            </button>
          </div>
        </div>
        <div className="field__row">
          <button type="button" className="btn btn--primary" disabled={busy || !inputPath} onClick={() => void run()}>
            {busy ? '处理中…' : '开始去水印'}
          </button>
          {busy && jobId ? (
            <button type="button" className="btn btn--ghost" onClick={() => void window.wanmeiAPI.aiCancelJob(jobId)}>
              取消
            </button>
          ) : null}
        </div>
        {busy ? <ProgressBar value={percent} label="处理中…" /> : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {outputPath ? (
          <button
            type="button"
            className="btn btn--ghost"
            style={{ marginTop: 12 }}
            onClick={() => void window.wanmeiAPI.showItemInFolder(outputPath)}
          >
            打开位置
          </button>
        ) : null}
      </section>
      <AiHistoryPanel tool="/ai/dewatermark" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
