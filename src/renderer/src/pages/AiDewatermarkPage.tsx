import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type {
  AiDewatermarkMark,
  DewatermarkQualityMode,
  GpuCapabilities,
  LamaModelStatus,
  TaskHistoryEntry
} from '../../../shared/types'
import { baseName } from '../utils/filePaths'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { DewatermarkRegionEditor } from './ai/DewatermarkRegionEditor'
import '../styles/components.css'

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'])

function extOf(path: string): string {
  const i = path.lastIndexOf('.')
  return i >= 0 ? path.slice(i).toLowerCase() : ''
}

function isImagePath(path: string): boolean {
  return IMAGE_EXTS.has(extOf(path))
}

export function AiDewatermarkPage(): React.JSX.Element {
  const [inputPath, setInputPath] = useState<string | null>(null)
  const [mediaKind, setMediaKind] = useState<'video' | 'image'>('video')
  const [mediaWidth, setMediaWidth] = useState(0)
  const [mediaHeight, setMediaHeight] = useState(0)
  const [durationSec, setDurationSec] = useState(0)
  const [marks, setMarks] = useState<AiDewatermarkMark[]>([])
  const [outputDir, setOutputDir] = useState('')
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [qualityMode, setQualityMode] = useState<DewatermarkQualityMode>('fast')
  const [previewSparse, setPreviewSparse] = useState(false)
  const [useGpu, setUseGpu] = useState(true)
  const [gpu, setGpu] = useState<GpuCapabilities | null>(null)
  const [lama, setLama] = useState<LamaModelStatus | null>(null)
  const [lamaDownloading, setLamaDownloading] = useState(false)
  const [lamaDlPercent, setLamaDlPercent] = useState(0)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    void Promise.all([
      window.wanmeiAPI.getGpuCapabilities(),
      window.wanmeiAPI.getUserSettings(),
      window.wanmeiAPI.aiLamaModelStatus()
    ]).then(([caps, settings, model]) => {
      setGpu(caps)
      setUseGpu(Boolean(caps.recommendGpu && settings.preferGpu))
      if (settings.defaultOutputDir) setOutputDir(settings.defaultOutputDir)
      setLama(model)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onAiJobProgress((job) => {
      setJobId(job.id)
      setPercent(job.percent)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onAiLamaModelDownloadProgress((p) => {
      setLamaDlPercent(p.percent)
    })
  }, [])

  async function refreshLama(): Promise<void> {
    setLama(await window.wanmeiAPI.aiLamaModelStatus())
  }

  async function downloadLama(force = false): Promise<void> {
    setLamaDownloading(true)
    setLamaDlPercent(0)
    setMessage(null)
    try {
      const status = await window.wanmeiAPI.aiDownloadLamaModel(force)
      setLama(status)
      setMessage({ type: 'ok', text: force ? 'LaMa 模型已重新下载并校验通过' : 'LaMa 模型已就绪' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setLamaDownloading(false)
      await refreshLama()
    }
  }

  async function loadMedia(path: string): Promise<void> {
    setInputPath(path)
    setMarks([])
    setOutputPath(null)
    setMessage(null)
    setDurationSec(0)
    try {
      if (isImagePath(path)) {
        const info = await window.wanmeiAPI.probeImage(path)
        setMediaKind('image')
        setMediaWidth(info.width)
        setMediaHeight(info.height)
      } else {
        const info = await window.wanmeiAPI.probeVideo(path)
        setMediaKind('video')
        setMediaWidth(info.width)
        setMediaHeight(info.height)
        setDurationSec(info.duration || 0)
      }
    } catch (err) {
      setMediaWidth(0)
      setMediaHeight(0)
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    if (typeof input.inputPath === 'string') {
      void loadMedia(input.inputPath).then(() => {
        const restored = restoreMarks(input)
        if (restored.length) setMarks(restored)
        if (
          input.qualityMode === 'fast' ||
          input.qualityMode === 'quality' ||
          input.qualityMode === 'ai'
        ) {
          setQualityMode(input.qualityMode)
        } else if (input.preferAiInpaint === true) {
          setQualityMode('ai')
        }
      })
    }
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  async function pickMedia(): Promise<void> {
    const videos = await window.wanmeiAPI.openVideosDialog()
    if (videos[0]) {
      await loadMedia(videos[0])
      return
    }
    const images = await window.wanmeiAPI.openImagesDialog()
    if (images[0]) await loadMedia(images[0])
  }

  async function run(): Promise<void> {
    if (!inputPath) {
      setMessage({ type: 'err', text: '请先选择图片或视频' })
      return
    }
    if (!marks.length) {
      setMessage({ type: 'err', text: '请先在画面上标记水印区域' })
      return
    }
    if (
      mediaKind === 'video' &&
      qualityMode === 'quality' &&
      durationSec > 60 &&
      !window.confirm(
        '精细模式（removelogo）对长视频会非常慢。建议先裁 30 秒样片试效果。仍要继续？'
      )
    ) {
      return
    }
    if (qualityMode === 'ai' && !lama?.ready) {
      setMessage({ type: 'err', text: '请先下载 LaMa 模型，或改用快速/精细模式' })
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
        marks,
        qualityMode,
        sampleStepSec:
          qualityMode === 'ai' && previewSparse && mediaKind === 'video' ? 1 : undefined,
        useGpu: mediaKind === 'video' ? Boolean(useGpu && gpu?.recommendGpu) : false
      })
      setOutputPath(result.outputPath)
      const encoderHint = result.encoder ? ` · ${result.encoder}` : ''
      setMessage({ type: 'ok', text: `已完成（${result.method}${encoderHint}）` })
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
        description="在视频/图片上框选水印区域（多处、旋转、铅笔）。可选快速 delogo、精细 removelogo 或本地 LaMa AI。请仅处理您有权编辑的素材。"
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
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => void pickMedia()}
            >
              选择文件
            </button>
          </div>
        </div>

        {inputPath && mediaWidth > 0 && mediaHeight > 0 ? (
          <DewatermarkRegionEditor
            mediaPath={inputPath}
            mediaKind={mediaKind}
            mediaWidth={mediaWidth}
            mediaHeight={mediaHeight}
            marks={marks}
            onChange={setMarks}
            disabled={busy}
          />
        ) : (
          <p className="field-hint">选择文件后，可在预览画面上框选一处或多处水印。</p>
        )}

        <div className="field" style={{ marginTop: 16 }}>
          <label>处理模式</label>
          <div className="field__row" style={{ flexWrap: 'wrap', gap: 12 }}>
            {(
              [
                { id: 'fast', label: '快速', hint: 'delogo，适合小块实心角标' },
                { id: 'quality', label: '精细', hint: 'removelogo，更慢，不规则框更好' },
                { id: 'ai', label: 'AI (LaMa)', hint: '本地神经网络补图，约 208MB 模型' }
              ] as const
            ).map((opt) => (
              <label key={opt.id} className="checkbox" style={{ marginBottom: 0 }}>
                <input
                  type="radio"
                  name="qualityMode"
                  checked={qualityMode === opt.id}
                  disabled={busy}
                  onChange={() => setQualityMode(opt.id)}
                />
                {opt.label}
                <span className="field-hint" style={{ marginLeft: 4 }}>
                  {opt.hint}
                </span>
              </label>
            ))}
          </div>
          {qualityMode === 'quality' ? (
            <p className="field-hint">精细模式明显更慢，建议先裁 30 秒样片验证效果。</p>
          ) : null}
          {qualityMode === 'ai' ? (
            <div style={{ marginTop: 8 }}>
              {lama?.ready ? (
                <div className="status status--ok" style={{ marginBottom: 8 }}>
                  LaMa 模型已就绪
                  <button
                    type="button"
                    className="btn btn--ghost"
                    style={{ marginLeft: 8 }}
                    disabled={busy || lamaDownloading}
                    onClick={() => void downloadLama(true)}
                  >
                    重新下载并校验
                  </button>
                </div>
              ) : (
                <div className="field__row">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    disabled={busy || lamaDownloading}
                    onClick={() => void downloadLama(false)}
                  >
                    {lamaDownloading ? `下载中 ${lamaDlPercent}%…` : '下载 LaMa 模型（约 208MB）'}
                  </button>
                </div>
              )}
              {lamaDownloading ? <ProgressBar value={lamaDlPercent} label="下载模型…" /> : null}
              {mediaKind === 'video' ? (
                <label className="checkbox" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={previewSparse}
                    disabled={busy}
                    onChange={(e) => setPreviewSparse(e.target.checked)}
                  />
                  抽稀预览（约 1 帧/秒，更快看效果；正式请关闭）
                </label>
              ) : null}
              <p className="field-hint">
                AI 失败时可改用精细或快速模式。模型约 208MB，优先从国内镜像下载；失败时可手动放到用户目录
                models/lama/（见文档）。
              </p>
            </div>
          ) : null}
        </div>

        <div className="field" style={{ marginTop: 16 }}>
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

        {mediaKind === 'video' ? (
          <>
            {gpu ? (
              <div
                className={`status ${gpu.recommendGpu ? 'status--ok' : 'status--err'}`}
                style={{ marginTop: 0, marginBottom: 12 }}
              >
                {gpu.summary}
              </div>
            ) : (
              <p className="field-hint">正在检测 GPU…</p>
            )}
            <label className="checkbox" style={{ marginBottom: 16 }}>
              <input
                type="checkbox"
                checked={useGpu}
                disabled={busy || !gpu?.recommendGpu}
                onChange={(e) => setUseGpu(e.target.checked)}
              />
              使用 GPU 加速编码
              {gpu?.recommendGpu
                ? `（${gpu.preferredEncoder}）`
                : '（当前不可用，将使用 CPU）'}
            </label>
          </>
        ) : null}

        <div className="field__row">
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy || !inputPath || marks.length === 0}
            onClick={() => void run()}
          >
            {busy ? '处理中…' : '开始去水印'}
          </button>
          {busy && jobId ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void window.wanmeiAPI.aiCancelJob(jobId)}
            >
              取消
            </button>
          ) : null}
        </div>
        {busy ? <ProgressBar value={percent} label="处理中…" /> : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>
            {message.text}
          </div>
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

function restoreMarks(input: Record<string, unknown>): AiDewatermarkMark[] {
  if (Array.isArray(input.marks)) {
    return input.marks.filter((m): m is AiDewatermarkMark => {
      if (!m || typeof m !== 'object') return false
      const rec = m as AiDewatermarkMark
      return typeof rec.id === 'string' && typeof rec.x === 'number' && typeof rec.width === 'number'
    })
  }
  const region = input.region
  if (region && typeof region === 'object') {
    const r = region as Record<string, unknown>
    if (
      typeof r.x === 'number' &&
      typeof r.y === 'number' &&
      typeof r.width === 'number' &&
      typeof r.height === 'number'
    ) {
      return [
        {
          id: 'legacy-region',
          kind: 'rect',
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          rotation: 0
        }
      ]
    }
  }
  return []
}
