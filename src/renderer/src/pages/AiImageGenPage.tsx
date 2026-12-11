import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  estimateAiCost,
  formatAiCostEstimate
} from '../../../shared/ai-model-pricing'
import {
  clampImageCount,
  pickImageSize,
  resolveImageModelParams
} from '../../../shared/ai-image-params'
import type {
  AiConversationAttachment,
  AiImageModelParams
} from '../../../shared/types'
import { AiModelSelect } from '../components/AiModelSelect'
import { ProgressBar } from '../components/ProgressBar'
import { baseName } from '../utils/filePaths'
import { AiComposerBox } from './ai/AiComposerBox'
import { AiComposerChipSelect } from './ai/AiComposerChipSelect'
import { AiConversationLayout } from './ai/AiConversationLayout'
import { AiConversationMessages } from './ai/AiConversationMessages'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiImageParamFields } from './ai/AiImageParamFields'
import { AiKeyGate } from './ai/AiKeyGate'
import { AiModelInfoCard } from './ai/AiModelInfoCard'
import { useAiConversations } from './ai/useAiConversations'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

export function AiImageGenPage(): React.JSX.Element {
  const {
    availableModels,
    selectedModelId,
    setSelectedModelId,
    selectedOption,
    providerId,
    model,
    hasAnyKey
  } = useAiModels('image')

  const chatModels = useAiModels('chat')

  const params = useMemo(
    () => resolveImageModelParams(selectedOption?.params as AiImageModelParams | undefined),
    [selectedOption?.params]
  )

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
  } = useAiConversations('image')

  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('')
  const [size, setSize] = useState(params.defaultSize)
  const [n, setN] = useState(params.n.default)
  const [seed, setSeed] = useState('')
  const [quality, setQuality] = useState(params.qualities?.[0]?.id || 'standard')
  const [style, setStyle] = useState(params.styles?.[0]?.id || '')
  const [referenceImagePaths, setReferenceImagePaths] = useState<string[]>([])
  const [refMode, setRefMode] = useState(params.refModes?.[0]?.id || 'repaint')
  const [refStrength, setRefStrength] = useState(0.7)
  const [transparentBackground, setTransparentBackground] = useState(false)
  const [outputDir, setOutputDir] = useState('')
  const [pendingRefs, setPendingRefs] = useState<AiConversationAttachment[]>([])
  const [paramsOpen, setParamsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    setSize((prev) => pickImageSize(prev, params))
    setN((prev) => clampImageCount(prev, params))
    if (params.qualities?.length) {
      setQuality((prev) =>
        params.qualities!.some((q) => q.id === prev) ? prev : params.qualities![0].id
      )
    }
    if (params.styles?.length) {
      setStyle((prev) =>
        params.styles!.some((s) => s.id === prev) ? prev : params.styles![0].id
      )
    } else {
      setStyle('')
    }
    if (params.refModes?.length) {
      setRefMode((prev) =>
        params.refModes!.some((m) => m.id === prev) ? prev : params.refModes![0].id
      )
    }
    const maxRefs = params.maxReferenceImages ?? 0
    setReferenceImagePaths((prev) => (maxRefs > 0 ? prev.slice(0, maxRefs) : []))
    if (!params.transparentBackground) setTransparentBackground(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅随型号 params 变化重置
  }, [selectedModelId, params])

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  const ensureConversation = useCallback(async () => {
    if (activeId && conversation) return conversation
    return createNew()
  }, [activeId, conversation, createNew])

  async function send(): Promise<void> {
    if (!providerId || !model || !prompt.trim()) {
      setMessage({ type: 'err', text: '请填写提示词并选择模型' })
      return
    }
    setMessage(null)
    setBusy(true)
    setPercent(0)
    setStatusMsg('开始处理')
    const unsub = window.wanmeiAPI.onAiJobProgress((job) => {
      if (job.tool !== '/ai/image') return
      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')
    })
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { image: selectedModelId } })
      const conv = await ensureConversation()
      const seedNum = seed.trim() === '' ? undefined : Number(seed)
      const maxRefs = params.maxReferenceImages ?? 0
      const refs = [
        ...pendingRefs.filter((a) => a.kind === 'image').map((a) => a.path),
        ...referenceImagePaths
      ]
      const uniqueRefs = Array.from(new Set(refs)).slice(0, Math.max(maxRefs, refs.length))

      await window.wanmeiAPI.aiSendConversationTurn({
        conversationId: conv.id,
        module: 'image',
        providerId,
        model,
        content: prompt.trim(),
        attachments: pendingRefs.length ? pendingRefs : undefined,
        rewriteProviderId: chatModels.providerId || undefined,
        rewriteModel: chatModels.model || undefined,
        params: {
          negativePrompt:
            params.negativePrompt !== false && negativePrompt.trim()
              ? negativePrompt.trim()
              : undefined,
          size: pickImageSize(size, params),
          n: clampImageCount(n, params),
          seed: Number.isFinite(seedNum) ? seedNum : undefined,
          quality: params.qualities?.length ? quality : undefined,
          style: params.styles?.length ? style || undefined : undefined,
          referenceImagePaths: maxRefs > 0 ? uniqueRefs.slice(0, maxRefs) : undefined,
          refMode: maxRefs > 0 && params.refModes?.length ? refMode : undefined,
          refStrength:
            maxRefs > 0 && params.refModes?.length && uniqueRefs.length ? refStrength : undefined,
          background:
            params.transparentBackground && transparentBackground ? 'transparent' : undefined,
          outputDir: outputDir || undefined
        }
      })
      setPrompt('')
      setPendingRefs([])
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
  const sizeLabel = params.sizes.find((s) => s.id === size)?.label || size
  const nLocked = params.n.min === params.n.max
  const nOptions = Array.from(
    { length: params.n.max - params.n.min + 1 },
    (_, i) => {
      const v = params.n.min + i
      return { id: String(v), label: `×${v}` }
    }
  )
  const moreDot =
    Boolean(negativePrompt.trim()) ||
    Boolean(seed.trim()) ||
    transparentBackground ||
    pendingRefs.length > 0 ||
    referenceImagePaths.length > 0
  const costEstimate = useMemo(() => {
    const amount = estimateAiCost(selectedOption?.pricing, {
      images: clampImageCount(n, params),
      quality
    })
    return formatAiCostEstimate(amount, selectedOption?.pricing)
  }, [selectedOption?.pricing, n, params, quality])

  return (
    <AiConversationLayout
      title="图片生成"
      description="会话式出图：多轮修改会基于历史改写提示词；可点选上轮图片作为参考。切页后任务继续。"
      summaries={summaries}
      activeId={activeId}
      onSelect={setActiveId}
      onCreate={() => void createNew()}
      onRename={askRename}
      onDelete={askDelete}
      banner={<AiKeyGate hasAnyKey={hasAnyKey} />}
      composer={
        <AiComposerBox
          value={prompt}
          onChange={setPrompt}
          placeholder={
            messages.length
              ? '描述修改意图，例如：换成夜景、背景虚化更强…'
              : '描述你想生成的画面…'
          }
          disabled={busy || !hasAnyKey}
          onSubmit={() => void send()}
          moduleLabel="图片生成"
          modelChip={
            <AiModelSelect
              id="ai-img-model"
              value={selectedModelId}
              options={availableModels}
              disabled={busy}
              onChange={setSelectedModelId}
            />
          }
          barChips={
            <>
              <AiComposerChipSelect
                id="ai-img-size-chip"
                label={sizeLabel}
                title="尺寸 / 分辨率"
                value={size}
                options={params.sizes.map((s) => ({ id: s.id, label: s.label }))}
                disabled={busy}
                onChange={setSize}
              />
              <AiComposerChipSelect
                id="ai-img-n-chip"
                label={`×${clampImageCount(n, params)}`}
                title="张数"
                value={String(clampImageCount(n, params))}
                options={nOptions}
                disabled={busy || nLocked}
                onChange={(id) => setN(clampImageCount(Number(id) || params.n.default, params))}
              />
              {params.qualities?.length ? (
                <AiComposerChipSelect
                  id="ai-img-quality-chip"
                  label={params.qualities.find((q) => q.id === quality)?.label || quality}
                  title="画质"
                  value={quality}
                  options={params.qualities.map((q) => ({ id: q.id, label: q.label }))}
                  disabled={busy}
                  onChange={setQuality}
                />
              ) : null}
              {params.styles?.length ? (
                <AiComposerChipSelect
                  id="ai-img-style-chip"
                  label={params.styles.find((s) => s.id === style)?.label || style || '风格'}
                  title="风格"
                  value={style}
                  options={params.styles.map((s) => ({ id: s.id, label: s.label }))}
                  disabled={busy}
                  onChange={setStyle}
                />
              ) : null}
            </>
          }
          moreDot={moreDot}
          paramsOpen={paramsOpen}
          onParamsOpenChange={setParamsOpen}
          costEstimate={costEstimate}
          costEstimateTitle={selectedOption?.pricing?.note}
          paramsPanel={
            <>
              <AiModelInfoCard
                description={selectedOption?.description}
                features={selectedOption?.features}
              />
              <AiImageParamFields
                params={params}
                busy={busy}
                negativePrompt={negativePrompt}
                onNegativePromptChange={setNegativePrompt}
                seed={seed}
                onSeedChange={setSeed}
                referenceImagePaths={referenceImagePaths}
                onReferenceImagePathsChange={setReferenceImagePaths}
                refMode={refMode}
                onRefModeChange={setRefMode}
                refStrength={refStrength}
                onRefStrengthChange={setRefStrength}
                transparentBackground={transparentBackground}
                onTransparentBackgroundChange={setTransparentBackground}
              />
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
          leadingActions={
            pendingRefs.length ? (
              <span className="ai-composer__module-chip" title={pendingRefs.map((r) => baseName(r.path)).join('、')}>
                参考 {pendingRefs.length}
                <button
                  type="button"
                  className="btn btn--ghost"
                  style={{ padding: '0 4px', minHeight: 0 }}
                  onClick={() => setPendingRefs([])}
                >
                  ×
                </button>
              </span>
            ) : null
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
          footerHint="Ctrl/⌘ + Enter 发送 · 多轮将自动改写提示词"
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
      historyPanel={<AiHistoryPanel tool="/ai/image" refreshKey={historyKey} />}
    >
      <AiConversationMessages
        messages={messages}
        busy={busy}
        statusMsg={statusMsg}
        percent={percent}
        onOpenPath={(p) => void window.wanmeiAPI.showItemInFolder(p)}
        onUseAsReference={(path, kind) => {
          if (kind !== 'image') return
          setPendingRefs([{ kind: 'image', path }])
          const maxRefs = params.maxReferenceImages ?? 0
          if (maxRefs > 0) {
            setReferenceImagePaths((prev) =>
              Array.from(new Set([path, ...prev])).slice(0, maxRefs)
            )
          }
          setMessage({ type: 'ok', text: '已选为下一轮参考图' })
        }}
      />
    </AiConversationLayout>
  )
}
