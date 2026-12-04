import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { TaskHistoryEntry } from '../../../shared/types'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

export function AiVideoGenPage(): React.JSX.Element {
  const { availableModels, selectedModelId, setSelectedModelId, providerId, model, hasAnyKey } =
    useAiModels('video')
  const [prompt, setPrompt] = useState('')
  const [imagePath, setImagePath] = useState<string | null>(null)
  const [durationSec, setDurationSec] = useState(5)
  const [aspectRatio, setAspectRatio] = useState('16:9')
  const [outputDir, setOutputDir] = useState('')
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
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
      setStatusMsg(job.message || '')
    })
  }, [])

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    if (typeof input.prompt === 'string') setPrompt(input.prompt)
    if (typeof input.imagePath === 'string') setImagePath(input.imagePath)
    if (typeof input.durationSec === 'number') setDurationSec(input.durationSec)
    if (typeof input.aspectRatio === 'string') setAspectRatio(input.aspectRatio)
    if (typeof input.outputDir === 'string') setOutputDir(input.outputDir)
    const modelId = modelIdFromInput(input)
    if (modelId && availableModels.some((m) => m.id === modelId)) {
      setSelectedModelId(modelId)
    }
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  async function run(): Promise<void> {
    if (!providerId || !model || !prompt.trim()) {
      setMessage({ type: 'err', text: '请填写提示词并选择模型' })
      return
    }
    setBusy(true)
    setMessage(null)
    setOutputPath(null)
    setPercent(0)
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { video: selectedModelId } })
      const result = await window.wanmeiAPI.aiGenerateVideo({
        providerId,
        model,
        prompt: prompt.trim(),
        imagePath: imagePath || undefined,
        durationSec,
        aspectRatio,
        outputDir: outputDir || undefined
      })
      setOutputPath(result.outputPath)
      setMessage({ type: 'ok', text: '视频已生成' })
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
        title="AI 视频生成"
        description="文生 / 图生短视频。支持可灵、通义万相视频（异步任务，耗时较长）。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />
      <section className="panel">
        <div className="field">
          <label htmlFor="ai-vid-model">模型</label>
          <select
            id="ai-vid-model"
            value={selectedModelId}
            onChange={(e) => setSelectedModelId(e.target.value)}
            disabled={busy}
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ai-vid-prompt">提示词</label>
          <textarea
            id="ai-vid-prompt"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <label>参考图（图生视频，可选）</label>
          <div className="field__row">
            <input type="text" value={imagePath || ''} readOnly placeholder="未选择" />
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() =>
                void window.wanmeiAPI.openImageDialog().then((p) => p && setImagePath(p))
              }
            >
              选图
            </button>
            {imagePath ? (
              <button
                type="button"
                className="btn btn--ghost"
                disabled={busy}
                onClick={() => setImagePath(null)}
              >
                清除
              </button>
            ) : null}
          </div>
        </div>
        <div className="field__row">
          <div className="field">
            <label htmlFor="ai-vid-dur">时长（秒）</label>
            <select
              id="ai-vid-dur"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              disabled={busy}
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="ai-vid-ar">比例</label>
            <select
              id="ai-vid-ar"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              disabled={busy}
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="1:1">1:1</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label>输出目录</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="默认文档/WanmeiAI" />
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
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy || !hasAnyKey}
            onClick={() => void run()}
          >
            {busy ? '生成中…' : '生成视频'}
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
        {busy ? (
          <>
            <ProgressBar value={percent} label={statusMsg || '生成中…'} />
            {statusMsg ? <p className="field-hint">{statusMsg}</p> : null}
          </>
        ) : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {outputPath ? (
          <div style={{ marginTop: 12 }}>
            <video controls src={`file://${outputPath}`} style={{ maxWidth: '100%', maxHeight: 360 }} />
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void window.wanmeiAPI.showItemInFolder(outputPath)}
            >
              打开位置
            </button>
          </div>
        ) : null}
      </section>
      <AiHistoryPanel tool="/ai/video" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
