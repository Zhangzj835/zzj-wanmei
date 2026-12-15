import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  estimateAiCost,
  formatAiCostEstimate
} from '../../../shared/ai-model-pricing'
import { defaultVoiceForProvider, voicesForProvider } from '../../../shared/ai-voices'
import { AiModelSelect } from '../components/AiModelSelect'
import { ProgressBar } from '../components/ProgressBar'
import { AiComposerBox } from './ai/AiComposerBox'
import { AiComposerChipSelect } from './ai/AiComposerChipSelect'
import { AiConversationLayout } from './ai/AiConversationLayout'
import { AiConversationMessages } from './ai/AiConversationMessages'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { useAiConversations } from './ai/useAiConversations'
import { useAiModels } from './ai/useAiModels'
import { getVoicePreviewUrl, hasVoicePreview } from './ai/voicePreviewUrls'
import '../styles/components.css'

export function AiAudioGenPage(): React.JSX.Element {
  const location = useLocation()
  const incoming = (location.state as { text?: string } | null)?.text
  const {
    availableModels,
    selectedModelId,
    setSelectedModelId,
    selectedOption,
    providerId,
    model,
    hasAnyKey
  } = useAiModels('audio')
  const chatModels = useAiModels('chat')

  const {
    summaries,
    activeId,
    conversation,
    setActiveId,
    reloadList,
    reloadActive,
    createNew,
    rename,
    remove
  } = useAiConversations('audio')

  const [text, setText] = useState(incoming || '')
  const [voice, setVoice] = useState('Cherry')
  const [speed, setSpeed] = useState(1)
  const [format, setFormat] = useState<'mp3' | 'wav'>('mp3')
  const [outputDir, setOutputDir] = useState('')
  const [paramsOpen, setParamsOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)

  const voiceOptions = useMemo(() => voicesForProvider(providerId, model), [providerId, model])
  const canPreview = hasVoicePreview(providerId, voice)
  const voiceLabel = voiceOptions.find((v) => v.id === voice)?.label || voice
  const speedOptions = Array.from({ length: 16 }, (_, i) => {
    const v = Math.round((0.5 + i * 0.1) * 10) / 10
    return { id: String(v), label: `${v}x` }
  })
  const costEstimate = useMemo(() => {
    const amount = estimateAiCost(selectedOption?.pricing, {
      chars: Math.max(1, text.trim().length),
      requests: 1
    })
    return formatAiCostEstimate(amount, selectedOption?.pricing)
  }, [selectedOption?.pricing, text])

  const ensureConversation = useCallback(async () => {
    if (activeId && conversation) return conversation
    return createNew()
  }, [activeId, conversation, createNew])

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
    void el.play().catch(() => undefined)
  }, [previewUrl])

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

  async function send(): Promise<void> {
    if (!providerId || !model || !text.trim()) {
      setMessage({ type: 'err', text: '请填写文本并选择模型' })
      return
    }
    setMessage(null)
    setBusy(true)
    setPercent(0)
    setStatusMsg('开始处理')
    const unsub = window.wanmeiAPI.onAiJobProgress((job) => {
      if (job.tool !== '/ai/audio') return
      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')
    })
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { audio: selectedModelId } })
      const conv = await ensureConversation()
      await window.wanmeiAPI.aiSendConversationTurn({
        conversationId: conv.id,
        module: 'audio',
        providerId,
        model,
        content: text.trim(),
        rewriteProviderId: chatModels.providerId || undefined,
        rewriteModel: chatModels.model || undefined,
        params: {
          voice,
          speed,
          format,
          outputDir: outputDir || undefined
        }
      })
      setText('')
      setParamsOpen(false)
      await reloadActive()
      await reloadList()
      setHistoryKey((k) => k + 1)
      setMessage({ type: 'ok', text: '已生成' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
      await reloadActive()
      await reloadList()
      setHistoryKey((k) => k + 1)
    } finally {
      unsub()
      setBusy(false)
      setJobId(null)
      setPercent(0)
      setStatusMsg('')
    }
  }

  function askRename(id: string): void {
    const current = summaries.find((s) => s.id === id)?.title || ''
    const next = window.prompt('会话名称', current)
    if (next == null || !next.trim()) return
    void rename(id, next.trim())
  }

  function askDelete(id: string): void {
    if (!window.confirm('确定删除该会话？')) return
    void remove(id)
  }

  const messages = conversation?.messages || []

  return (
    <AiConversationLayout
      title="音频生成"
      description="会话式文本转语音。多轮可改写口播稿再合成；可从脚本页「送配音」带入文案。"
      summaries={summaries}
      activeId={activeId}
      onSelect={setActiveId}
      onCreate={() => void createNew()}
      onRename={askRename}
      onDelete={askDelete}
      banner={<AiKeyGate hasAnyKey={hasAnyKey} />}
      composer={
        <AiComposerBox
          value={text}
          onChange={setText}
          placeholder={
            messages.length
              ? '继续修改口播，例如：再口语一点、缩短到 30 秒…'
              : '输入要朗读的口播文本…'
          }
          disabled={busy || !hasAnyKey}
          onSubmit={() => void send()}
          moduleLabel="配音生成"
          modelChip={
            <AiModelSelect
              id="ai-aud-model"
              value={selectedModelId}
              options={availableModels}
              disabled={busy}
              onChange={setSelectedModelId}
            />
          }
          barChips={
            <>
              <AiComposerChipSelect
                id="ai-aud-voice-chip"
                label={voiceLabel}
                title="音色"
                value={voice}
                options={voiceOptions.map((v) => ({ id: v.id, label: v.label }))}
                disabled={busy || !voiceOptions.length}
                onChange={(id) => {
                  setVoice(id)
                  setPreviewUrl(null)
                }}
              />
              <AiComposerChipSelect
                id="ai-aud-speed-chip"
                label={`${speed}x`}
                title="语速"
                value={String(speed)}
                options={speedOptions}
                disabled={busy}
                onChange={(id) => setSpeed(Number(id) || 1)}
              />
              <AiComposerChipSelect
                id="ai-aud-fmt-chip"
                label={format.toUpperCase()}
                title="格式"
                value={format}
                options={[
                  { id: 'mp3', label: 'MP3' },
                  { id: 'wav', label: 'WAV' }
                ]}
                disabled={busy}
                onChange={(id) => setFormat(id as 'mp3' | 'wav')}
              />
            </>
          }
          moreDot={Boolean(outputDir) || Boolean(previewUrl)}
          paramsOpen={paramsOpen}
          onParamsOpenChange={setParamsOpen}
          costEstimate={costEstimate}
          costEstimateTitle={selectedOption?.pricing?.note}
          paramsPanel={
            <>
              <div className="field">
                <label>音色试听</label>
                <div className="field__row">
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
                      ? '点击「试听」播放预置样音（不调用 API）。'
                      : '当前音色暂无预置试听。'}
                  </p>
                )}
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
            </>
          }
          trailingActions={
            busy && jobId ? (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => void window.wanmeiAPI.aiCancelJob(jobId)}
              >
                取消
              </button>
            ) : null
          }
          footerHint="Ctrl/⌘ + Enter 发送 · 多轮将按上下文改写口播稿"
          status={
            <>
              {busy ? <ProgressBar value={percent} label={statusMsg || '生成中…'} /> : null}
              {message ? (
                <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>
                  {message.text}
                </div>
              ) : null}
            </>
          }
        />
      }
      historyPanel={<AiHistoryPanel tool="/ai/audio" refreshKey={historyKey} />}
    >
      <AiConversationMessages
        messages={messages}
        busy={busy}
        statusMsg={statusMsg}
        percent={percent}
        onOpenPath={(p) => void window.wanmeiAPI.showItemInFolder(p)}
        footerActions={(m) =>
          m.generation?.prompt ? (
            <details className="ai-conv-prompt-detail">
              <summary>本轮口播稿</summary>
              <pre>{m.generation.prompt}</pre>
            </details>
          ) : null
        }
      />
    </AiConversationLayout>
  )
}
