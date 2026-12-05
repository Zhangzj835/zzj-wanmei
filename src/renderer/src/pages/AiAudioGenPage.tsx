import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AiModelSelect } from '../components/AiModelSelect'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { AiJob, TaskHistoryEntry } from '../../../shared/types'
import { defaultVoiceForProvider, voicesForProvider } from '../../../shared/ai-voices'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiJobSession } from './ai/useAiJobSession'
import { useAiModels } from './ai/useAiModels'
import { getVoicePreviewUrl, hasVoicePreview } from './ai/voicePreviewUrls'
import { toMediaSrc } from '../utils/mediaSrc'
import '../styles/components.css'

export function AiAudioGenPage(): React.JSX.Element {
  const location = useLocation()
  const incoming = (location.state as { text?: string } | null)?.text
  const { availableModels, selectedModelId, setSelectedModelId, providerId, model, hasAnyKey } =
    useAiModels('audio')
  const [text, setText] = useState(incoming || '')
  const [voice, setVoice] = useState('Cherry')
  const [speed, setSpeed] = useState(1)
  const [format, setFormat] = useState<'mp3' | 'wav'>('mp3')
  const [outputDir, setOutputDir] = useState('')
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)

  const voiceOptions = useMemo(() => voicesForProvider(providerId, model), [providerId, model])
  const canPreview = hasVoicePreview(providerId, voice)

  const applyInput = useCallback(
    (input: Record<string, unknown>) => {
      if (typeof input.text === 'string') setText(input.text)
      if (typeof input.voice === 'string') setVoice(input.voice)
      if (typeof input.speed === 'number') setSpeed(input.speed)
      if (input.format === 'mp3' || input.format === 'wav') setFormat(input.format)
      if (typeof input.outputDir === 'string') setOutputDir(input.outputDir)
      const modelId = modelIdFromInput(input)
      if (modelId) setSelectedModelId(modelId)
    },
    [setSelectedModelId]
  )

  const onSucceeded = useCallback((job: AiJob) => {
    const path =
      (typeof job.output?.outputPath === 'string' && job.output.outputPath) ||
      job.outputPath ||
      null
    if (path) setOutputPath(path)
    setMessage({ type: 'ok', text: '配音已生成' })
  }, [])

  const onFailed = useCallback((job: AiJob) => {
    setMessage({ type: 'err', text: job.error || job.message || '配音生成失败' })
  }, [])

  const onResumed = useCallback((job: AiJob) => {
    setMessage({
      type: 'ok',
      text:
        job.status === 'queued' || job.status === 'running'
          ? '已接回进行中的配音任务'
          : '已恢复近期完成的配音任务'
    })
  }, [])

  const { busy, percent, statusMsg, jobId, historyKey, cancelJob, runTracked } = useAiJobSession(
    '/ai/audio',
    { applyInput, onSucceeded, onFailed, onResumed }
  )

  useEffect(() => {
    if (incoming) setText(incoming)
  }, [incoming])

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  useEffect(() => {
    if (!providerId) return
    const allowed = voicesForProvider(providerId, model)
    if (!allowed.some((v) => v.id === voice)) {
      setVoice(defaultVoiceForProvider(providerId, model))
    }
  }, [providerId, model, voice])

  useEffect(() => {
    if (!previewUrl || !previewAudioRef.current) return
    const el = previewAudioRef.current
    el.load()
    void el.play().catch(() => {
      /* 用户手势限制时忽略 */
    })
  }, [previewUrl])

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    if (typeof input.text === 'string') setText(input.text)
    if (typeof input.voice === 'string') setVoice(input.voice)
    if (typeof input.speed === 'number') setSpeed(input.speed)
    if (input.format === 'mp3' || input.format === 'wav') setFormat(input.format)
    if (typeof input.outputDir === 'string') setOutputDir(input.outputDir)
    const modelId = modelIdFromInput(input)
    if (modelId && availableModels.some((m) => m.id === modelId)) {
      setSelectedModelId(modelId)
    }
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  function previewVoice(): void {
    const url = getVoicePreviewUrl(providerId, voice)
    if (!url) {
      setMessage({ type: 'err', text: '当前音色暂无预置试听音频' })
      return
    }
    setMessage(null)
    if (previewUrl === url && previewAudioRef.current) {
      previewAudioRef.current.currentTime = 0
      void previewAudioRef.current.play().catch(() => undefined)
      return
    }
    setPreviewUrl(url)
  }

  async function run(): Promise<void> {
    if (!providerId || !model || !text.trim()) {
      setMessage({ type: 'err', text: '请填写文本并选择模型' })
      return
    }
    setMessage(null)
    setOutputPath(null)
    void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { audio: selectedModelId } })
    await runTracked(() =>
      window.wanmeiAPI.aiGenerateAudio({
        providerId,
        model,
        text: text.trim(),
        voice,
        speed,
        format,
        outputDir: outputDir || undefined
      })
    )
  }

  return (
    <div>
      <PageHeader
        title="音频生成"
        description="文本转语音（TTS）。可从脚本页「送配音」带入文案；切页后任务继续，回来可接进度。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />
      <section className="panel">
        <div className="field">
          <label htmlFor="ai-aud-model">模型</label>
          <AiModelSelect
            id="ai-aud-model"
            value={selectedModelId}
            options={availableModels}
            disabled={busy}
            onChange={setSelectedModelId}
          />
        </div>
        <div className="field">
          <label htmlFor="ai-aud-text">口播文本</label>
          <textarea
            id="ai-aud-text"
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field__row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-aud-voice">音色</label>
            <div className="field__row">
              <select
                id="ai-aud-voice"
                value={voice}
                onChange={(e) => {
                  setVoice(e.target.value)
                  setPreviewUrl(null)
                }}
                disabled={busy || !voiceOptions.length}
              >
                {voiceOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--secondary"
                disabled={busy || !canPreview}
                onClick={() => previewVoice()}
              >
                试听
              </button>
            </div>
            {previewUrl ? (
              <audio
                ref={previewAudioRef}
                controls
                src={previewUrl}
                style={{ display: 'block', marginTop: 8, maxWidth: '100%' }}
              />
            ) : (
              <p className="field-hint">
                {canPreview
                  ? '点击「试听」播放当前音色的预置样音（不调用 API）。'
                  : '当前音色暂无预置试听音频。'}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="ai-aud-speed">语速</label>
            <input
              id="ai-aud-speed"
              type="number"
              min={0.5}
              max={2}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value) || 1)}
              disabled={busy}
            />
          </div>
          <div className="field">
            <label htmlFor="ai-aud-fmt">格式</label>
            <select
              id="ai-aud-fmt"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'mp3' | 'wav')}
              disabled={busy}
            >
              <option value="mp3">MP3</option>
              <option value="wav">WAV</option>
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
            {busy ? '生成中…' : '生成配音'}
          </button>
          {busy && jobId ? (
            <button type="button" className="btn btn--ghost" onClick={() => void cancelJob()}>
              取消
            </button>
          ) : null}
        </div>
        {busy ? (
          <>
            <ProgressBar value={percent} label={statusMsg || '生成中…'} />
            {jobId ? <p className="field-hint">任务 ID：{jobId}</p> : null}
          </>
        ) : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {outputPath ? (
          <div className="field__row" style={{ marginTop: 12 }}>
            <audio controls src={toMediaSrc(outputPath)} style={{ maxWidth: '100%' }} />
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
      <AiHistoryPanel tool="/ai/audio" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
