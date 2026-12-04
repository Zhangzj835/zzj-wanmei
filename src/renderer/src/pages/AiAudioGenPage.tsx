import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { TaskHistoryEntry } from '../../../shared/types'
import {
  VOICE_PREVIEW_TEXT,
  defaultVoiceForProvider,
  voicesForProvider
} from '../../../shared/ai-voices'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiModels } from './ai/useAiModels'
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
  const [previewPath, setPreviewPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [percent, setPercent] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)

  const voiceOptions = useMemo(() => voicesForProvider(providerId, model), [providerId, model])

  useEffect(() => {
    if (incoming) setText(incoming)
  }, [incoming])

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onTaskProgress((p) => setPercent(p.percent))
  }, [])

  useEffect(() => {
    if (!providerId) return
    const allowed = voicesForProvider(providerId, model)
    if (!allowed.some((v) => v.id === voice)) {
      setVoice(defaultVoiceForProvider(providerId, model))
    }
  }, [providerId, model, voice])

  useEffect(() => {
    if (!previewPath || !previewAudioRef.current) return
    const el = previewAudioRef.current
    el.load()
    void el.play().catch(() => {
      /* 用户手势限制时忽略 */
    })
  }, [previewPath])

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

  async function previewVoice(): Promise<void> {
    if (!providerId || !model) {
      setMessage({ type: 'err', text: '请先选择模型' })
      return
    }
    setPreviewing(true)
    setMessage(null)
    setPreviewPath(null)
    try {
      const result = await window.wanmeiAPI.aiGenerateAudio({
        providerId,
        model,
        text: VOICE_PREVIEW_TEXT,
        voice,
        speed,
        format,
        preview: true
      })
      setPreviewPath(result.outputPath)
      setMessage({ type: 'ok', text: '音色试听已生成' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setPreviewing(false)
    }
  }

  async function run(): Promise<void> {
    if (!providerId || !model || !text.trim()) {
      setMessage({ type: 'err', text: '请填写文本并选择模型' })
      return
    }
    setBusy(true)
    setMessage(null)
    setOutputPath(null)
    setPercent(0)
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { audio: selectedModelId } })
      const result = await window.wanmeiAPI.aiGenerateAudio({
        providerId,
        model,
        text: text.trim(),
        voice,
        speed,
        format,
        outputDir: outputDir || undefined
      })
      setOutputPath(result.outputPath)
      setMessage({ type: 'ok', text: '配音已生成' })
      setPercent(100)
      setHistoryKey((k) => k + 1)
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
      setHistoryKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  const locked = busy || previewing

  return (
    <div>
      <PageHeader
        title="AI 音频生成"
        description="文本转语音（TTS）。可从脚本页「送配音」带入文案；音色支持试听。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />
      <section className="panel">
        <div className="field">
          <label htmlFor="ai-aud-model">模型</label>
          <select
            id="ai-aud-model"
            value={selectedModelId}
            onChange={(e) => setSelectedModelId(e.target.value)}
            disabled={locked}
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ai-aud-text">口播文本</label>
          <textarea
            id="ai-aud-text"
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={locked}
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
                  setPreviewPath(null)
                }}
                disabled={locked || !voiceOptions.length}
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
                disabled={locked || !hasAnyKey || !providerId}
                onClick={() => void previewVoice()}
              >
                {previewing ? '试听中…' : '试听'}
              </button>
            </div>
            {previewPath ? (
              <audio
                ref={previewAudioRef}
                controls
                src={`file://${previewPath}`}
                style={{ display: 'block', marginTop: 8, maxWidth: '100%' }}
              />
            ) : (
              <p className="field-hint">点击「试听」用短句合成当前音色，确认后再正式生成。</p>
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
              disabled={locked}
            />
          </div>
          <div className="field">
            <label htmlFor="ai-aud-fmt">格式</label>
            <select
              id="ai-aud-fmt"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'mp3' | 'wav')}
              disabled={locked}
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
              disabled={locked}
              onClick={() =>
                void window.wanmeiAPI.openDirectoryDialog().then((d) => d && setOutputDir(d))
              }
            >
              选择
            </button>
          </div>
        </div>
        <button
          type="button"
          className="btn btn--primary"
          disabled={locked || !hasAnyKey}
          onClick={() => void run()}
        >
          {busy ? '生成中…' : '生成配音'}
        </button>
        {busy ? <ProgressBar value={percent} label="生成中…" /> : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {outputPath ? (
          <div className="field__row" style={{ marginTop: 12 }}>
            <audio controls src={`file://${outputPath}`} style={{ maxWidth: '100%' }} />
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
