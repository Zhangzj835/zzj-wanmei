import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  estimateAiCost,
  formatAiCostEstimate
} from '../../../shared/ai-model-pricing'
import {
  AI_VIDEO_INPUT_MODE_LABELS,
  clampVideoDurationSec,
  resolveVideoModelParams
} from '../../../shared/ai-video-params'
import type {
  AiConversationAttachment,
  AiVideoInputMode,
  AiVideoModelParams,
  AiVideoOmniTaskType
} from '../../../shared/types'
import { AiModelSelect } from '../components/AiModelSelect'
import { ProgressBar } from '../components/ProgressBar'
import { baseName } from '../utils/filePaths'
import { AiComposerBox } from './ai/AiComposerBox'
import { AiComposerChipSelect } from './ai/AiComposerChipSelect'
import { AiConversationLayout } from './ai/AiConversationLayout'
import { AiConversationMessages } from './ai/AiConversationMessages'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { AiVideoParamFields } from './ai/AiVideoParamFields'
import { useAiConversations } from './ai/useAiConversations'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

export function AiVideoGenPage(): React.JSX.Element {
  const {
    availableModels,
    selectedModelId,
    setSelectedModelId,
    selectedOption,
    providerId,
    model,
    hasAnyKey
  } = useAiModels('video')

  const chatModels = useAiModels('chat')

  const params = useMemo(
    () => resolveVideoModelParams(selectedOption?.params as AiVideoModelParams | undefined),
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
  } = useAiConversations('video')

  const [prompt, setPrompt] = useState('')
  const [inputMode, setInputMode] = useState<AiVideoInputMode>('text')
  const [imagePath, setImagePath] = useState<string | null>(null)
  const [lastFramePath, setLastFramePath] = useState<string | null>(null)
  const [referenceImagePaths, setReferenceImagePaths] = useState<string[]>([])
  const [referenceVideoPath, setReferenceVideoPath] = useState<string | null>(null)
  const [referenceAudioPath, setReferenceAudioPath] = useState<string | null>(null)
  const [omniTaskType, setOmniTaskType] = useState<AiVideoOmniTaskType>('auto')
  const [durationSec, setDurationSec] = useState(5)
  const [aspectRatio, setAspectRatio] = useState('16:9')
  const [resolution, setResolution] = useState('720p')
  const [mode, setMode] = useState('std')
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
    if (!params.inputModes.includes(inputMode)) {
      setInputMode(params.inputModes[0] || 'text')
    }
    setDurationSec((prev) => clampVideoDurationSec(prev, params))
    if (params.aspectRatios.length && !params.aspectRatios.includes(aspectRatio)) {
      setAspectRatio(params.aspectRatios[0])
    }
    if (params.resolutions?.length) {
      const list = params.resolutions
      setResolution((prev) =>
        list.includes(prev)
          ? prev
          : list.includes('720p')
            ? '720p'
            : list.includes('720P')
              ? '720P'
              : list[0]
      )
    }
    if (params.modes?.length && !params.modes.some((m) => m.id === mode)) {
      setMode(params.modes[0].id)
    }
    if (params.omniTaskTypes?.length && !params.omniTaskTypes.includes(omniTaskType)) {
      setOmniTaskType(params.omniTaskTypes[0])
    }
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

  function validateBeforeRun(): string | null {
    if (!providerId || !model || !prompt.trim()) return '请填写提示词并选择模型'
    if (inputMode === 'first_frame' && !imagePath && !pendingRefs.some((r) => r.kind === 'image')) {
      return '请选择首帧参考图'
    }
    if (inputMode === 'first_last_frame') {
      if (!imagePath) return '请选择首帧参考图'
      if (!lastFramePath) return '请选择尾帧参考图'
    }
    if (inputMode === 'omni') {
      const hasRef =
        referenceImagePaths.length > 0 ||
        Boolean(referenceVideoPath) ||
        Boolean(referenceAudioPath) ||
        pendingRefs.length > 0
      if (!hasRef) return '全模态参考至少需要参考图、参考视频或参考音频之一'
      if ((omniTaskType === 'edit' || omniTaskType === 'extend') && !referenceVideoPath) {
        return '编辑/延长任务需要选择参考视频'
      }
    }
    if (
      params.inputModes.length === 1 &&
      params.inputModes[0] === 'first_frame' &&
      !imagePath &&
      !pendingRefs.some((r) => r.kind === 'image')
    ) {
      return '该模型为图生视频，请选择参考图'
    }
    return null
  }

  async function send(): Promise<void> {
    const err = validateBeforeRun()
    if (err) {
      setMessage({ type: 'err', text: err })
      return
    }
    setMessage(null)
    setBusy(true)
    setPercent(0)
    setStatusMsg('开始处理')
    const unsub = window.wanmeiAPI.onAiJobProgress((job) => {
      if (job.tool !== '/ai/video') return
      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')
    })
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { video: selectedModelId } })
      const conv = await ensureConversation()
      const refImage = pendingRefs.find((r) => r.kind === 'image')?.path
      const refVideo = pendingRefs.find((r) => r.kind === 'video')?.path

      const effectiveDuration =
        inputMode === 'omni' && omniTaskType === 'edit'
          ? -1
          : clampVideoDurationSec(durationSec, params)
      const effectiveRatio =
        inputMode === 'omni' && (omniTaskType === 'edit' || omniTaskType === 'extend')
          ? 'adaptive'
          : aspectRatio

      await window.wanmeiAPI.aiSendConversationTurn({
        conversationId: conv.id,
        module: 'video',
        providerId: providerId!,
        model,
        content: prompt.trim(),
        attachments: pendingRefs.length ? pendingRefs : undefined,
        rewriteProviderId: chatModels.providerId || undefined,
        rewriteModel: chatModels.model || undefined,
        params: {
          inputMode,
          imagePath:
            inputMode === 'first_frame' || inputMode === 'first_last_frame'
              ? imagePath || refImage || undefined
              : undefined,
          lastFramePath:
            inputMode === 'first_last_frame' ? lastFramePath || undefined : undefined,
          referenceImagePaths:
            inputMode === 'omni' && referenceImagePaths.length
              ? referenceImagePaths
              : undefined,
          referenceVideoPath:
            inputMode === 'omni'
              ? referenceVideoPath || refVideo || undefined
              : refVideo || undefined,
          referenceAudioPath:
            inputMode === 'omni' ? referenceAudioPath || undefined : undefined,
          omniReferenceTaskType: inputMode === 'omni' ? omniTaskType : undefined,
          durationSec: effectiveDuration,
          aspectRatio: effectiveRatio,
          resolution: params.resolutions?.length ? resolution : undefined,
          mode: params.modes?.length ? mode : undefined,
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
    } catch (err2) {
      setMessage({ type: 'err', text: err2 instanceof Error ? err2.message : String(err2) })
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
  const lockAdaptive =
    inputMode === 'omni' && (omniTaskType === 'edit' || omniTaskType === 'extend')
  const lockDurationAuto = inputMode === 'omni' && omniTaskType === 'edit'
  const hideAspect =
    inputMode === 'first_frame' ||
    inputMode === 'first_last_frame' ||
    lockAdaptive ||
    params.aspectRatios.length === 0
  const durationValue = lockDurationAuto ? -1 : clampVideoDurationSec(durationSec, params)
  const durationOptions = [
    ...(params.durationSec.allowAuto ? [{ id: '-1', label: '智能时长' }] : []),
    ...Array.from(
      { length: params.durationSec.max - params.durationSec.min + 1 },
      (_, i) => {
        const sec = params.durationSec.min + i
        return { id: String(sec), label: `${sec}s` }
      }
    )
  ]
  const moreDot =
    Boolean(imagePath) ||
    Boolean(lastFramePath) ||
    referenceImagePaths.length > 0 ||
    Boolean(referenceVideoPath) ||
    Boolean(referenceAudioPath) ||
    pendingRefs.length > 0 ||
    inputMode !== 'text'
  const costEstimate = useMemo(() => {
    const amount = estimateAiCost(selectedOption?.pricing, {
      seconds: durationValue,
      defaultSeconds: params.durationSec.default,
      mode,
      resolution
    })
    return formatAiCostEstimate(amount, selectedOption?.pricing)
  }, [selectedOption?.pricing, durationValue, params.durationSec.default, mode, resolution])

  return (
    <AiConversationLayout
      title="视频生成"
      description="会话式出片：多轮修改会基于历史改写提示词；可点选上轮成片/帧作参考。切页后任务继续。"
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
              ? '描述修改意图，例如：镜头再推近、换成傍晚光线…'
              : '描述你想生成的视频画面与运动…'
          }
          disabled={busy || !hasAnyKey}
          onSubmit={() => void send()}
          moduleLabel="视频生成"
          modelChip={
            <AiModelSelect
              id="ai-vid-model"
              value={selectedModelId}
              options={availableModels}
              disabled={busy}
              onChange={setSelectedModelId}
            />
          }
          barChips={
            <>
              {params.inputModes.length > 1 ? (
                <AiComposerChipSelect
                  id="ai-vid-mode-chip"
                  label={AI_VIDEO_INPUT_MODE_LABELS[inputMode] || inputMode}
                  title="输入模式"
                  value={inputMode}
                  options={params.inputModes.map((m) => ({
                    id: m,
                    label: AI_VIDEO_INPUT_MODE_LABELS[m]
                  }))}
                  disabled={busy}
                  onChange={(id) => setInputMode(id as AiVideoInputMode)}
                />
              ) : null}
              <AiComposerChipSelect
                id="ai-vid-dur-chip"
                label={durationValue === -1 ? '智能时长' : `${durationValue}s`}
                title="时长"
                value={String(durationValue)}
                options={durationOptions}
                disabled={busy || lockDurationAuto}
                onChange={(id) => setDurationSec(Number(id))}
              />
              {!hideAspect ? (
                <AiComposerChipSelect
                  id="ai-vid-ratio-chip"
                  label={aspectRatio === 'adaptive' ? '自适应' : aspectRatio}
                  title="比例"
                  value={aspectRatio}
                  options={params.aspectRatios.map((r) => ({
                    id: r,
                    label: r === 'adaptive' ? '自适应' : r
                  }))}
                  disabled={busy}
                  onChange={setAspectRatio}
                />
              ) : lockAdaptive ? (
                <span className="ai-composer__param-chip" title="比例固定 adaptive">
                  <span className="ai-composer__param-chip-text">自适应</span>
                </span>
              ) : null}
              {params.resolutions?.length ? (
                <AiComposerChipSelect
                  id="ai-vid-res-chip"
                  label={resolution}
                  title="分辨率"
                  value={resolution}
                  options={params.resolutions.map((r) => ({ id: r, label: r }))}
                  disabled={busy}
                  onChange={setResolution}
                />
              ) : null}
              {params.modes?.length ? (
                <AiComposerChipSelect
                  id="ai-vid-quality-chip"
                  label={params.modes.find((m) => m.id === mode)?.label || mode}
                  title="清晰度"
                  value={mode}
                  options={params.modes.map((m) => ({ id: m.id, label: m.label }))}
                  disabled={busy}
                  onChange={setMode}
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
              <AiVideoParamFields
                params={params}
                busy={busy}
                inputMode={inputMode}
                imagePath={imagePath}
                onImagePathChange={setImagePath}
                lastFramePath={lastFramePath}
                onLastFramePathChange={setLastFramePath}
                referenceImagePaths={referenceImagePaths}
                onReferenceImagePathsChange={setReferenceImagePaths}
                referenceVideoPath={referenceVideoPath}
                onReferenceVideoPathChange={setReferenceVideoPath}
                referenceAudioPath={referenceAudioPath}
                onReferenceAudioPathChange={setReferenceAudioPath}
                omniTaskType={omniTaskType}
                onOmniTaskTypeChange={setOmniTaskType}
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
              <span
                className="ai-composer__module-chip"
                title={pendingRefs.map((r) => baseName(r.path)).join('、')}
              >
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
      historyPanel={<AiHistoryPanel tool="/ai/video" refreshKey={historyKey} />}
    >
      <AiConversationMessages
        messages={messages}
        busy={busy}
        statusMsg={statusMsg}
        percent={percent}
        onOpenPath={(p) => void window.wanmeiAPI.showItemInFolder(p)}
        onUseAsReference={(path, kind) => {
          setPendingRefs([{ kind, path }])
          if (kind === 'image') {
            setImagePath(path)
            if (inputMode === 'text' && params.inputModes.includes('first_frame')) {
              setInputMode('first_frame')
            }
          }
          if (kind === 'video') {
            setReferenceVideoPath(path)
            if (params.inputModes.includes('omni')) setInputMode('omni')
          }
          setMessage({ type: 'ok', text: '已选为下一轮参考' })
        }}
      />
    </AiConversationLayout>
  )
}
