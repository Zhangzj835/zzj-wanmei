import { useCallback, useEffect, useMemo, useState } from 'react'
import { AiModelSelect } from '../components/AiModelSelect'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import {
  clampVideoDurationSec,
  resolveVideoModelParams
} from '../../../shared/ai-video-params'
import type {
  AiJob,
  AiVideoInputMode,
  AiVideoModelParams,
  AiVideoOmniTaskType,
  TaskHistoryEntry
} from '../../../shared/types'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { AiVideoParamFields } from './ai/AiVideoParamFields'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiJobSession } from './ai/useAiJobSession'
import { useAiModels } from './ai/useAiModels'
import { toMediaSrc } from '../utils/mediaSrc'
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

  const params = useMemo(
    () => resolveVideoModelParams(selectedOption?.params as AiVideoModelParams | undefined),
    [selectedOption?.params]
  )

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
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // 切换模型时钳制参数到声明范围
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
      setResolution((prev) => (list.includes(prev) ? prev : list.includes('720p') ? '720p' : list.includes('720P') ? '720P' : list[0]))
    }
    if (params.modes?.length && !params.modes.some((m) => m.id === mode)) {
      setMode(params.modes[0].id)
    }
    if (params.omniTaskTypes?.length && !params.omniTaskTypes.includes(omniTaskType)) {
      setOmniTaskType(params.omniTaskTypes[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅随型号 params 变化重置
  }, [selectedModelId, params])

  const applyInput = useCallback(
    (input: Record<string, unknown>) => {
      applyVideoInput(input, {
        setPrompt,
        setImagePath,
        setLastFramePath,
        setReferenceImagePaths,
        setReferenceVideoPath,
        setReferenceAudioPath,
        setDurationSec,
        setAspectRatio,
        setResolution,
        setMode,
        setInputMode,
        setOmniTaskType,
        setOutputDir,
        setSelectedModelId
      })
    },
    [setSelectedModelId]
  )

  const onSucceeded = useCallback((job: AiJob) => {
    const path =
      (typeof job.output?.outputPath === 'string' && job.output.outputPath) ||
      job.outputPath ||
      null
    if (path) setOutputPath(path)
    setMessage({ type: 'ok', text: '视频已生成' })
  }, [])

  const onFailed = useCallback((job: AiJob) => {
    setMessage({ type: 'err', text: job.error || job.message || '视频生成失败' })
  }, [])

  const onResumed = useCallback((job: AiJob) => {
    setMessage({
      type: 'ok',
      text:
        job.status === 'queued' || job.status === 'running'
          ? '已接回进行中的视频任务'
          : '已恢复近期完成的视频任务'
    })
  }, [])

  const { busy, percent, statusMsg, jobId, historyKey, cancelJob, runTracked } = useAiJobSession(
    '/ai/video',
    { applyInput, onSucceeded, onFailed, onResumed }
  )

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    applyVideoInput(input, {
      setPrompt,
      setImagePath,
      setLastFramePath,
      setReferenceImagePaths,
      setReferenceVideoPath,
      setReferenceAudioPath,
      setDurationSec,
      setAspectRatio,
      setResolution,
      setMode,
      setInputMode,
      setOmniTaskType,
      setOutputDir,
      setSelectedModelId: (id) => {
        if (availableModels.some((m) => m.id === id)) setSelectedModelId(id)
      }
    })
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  function validateBeforeRun(): string | null {
    if (!providerId || !model || !prompt.trim()) return '请填写提示词并选择模型'
    if (inputMode === 'first_frame' && !imagePath) return '请选择首帧参考图'
    if (inputMode === 'first_last_frame') {
      if (!imagePath) return '请选择首帧参考图'
      if (!lastFramePath) return '请选择尾帧参考图'
    }
    if (inputMode === 'omni') {
      const hasRef =
        referenceImagePaths.length > 0 ||
        Boolean(referenceVideoPath) ||
        Boolean(referenceAudioPath)
      if (!hasRef) return '全模态参考至少需要参考图、参考视频或参考音频之一'
      if (
        (omniTaskType === 'edit' || omniTaskType === 'extend') &&
        !referenceVideoPath
      ) {
        return '编辑/延长任务需要选择参考视频'
      }
    }
    if (params.inputModes.length === 1 && params.inputModes[0] === 'first_frame' && !imagePath) {
      return '该模型为图生视频，请选择参考图'
    }
    return null
  }

  async function run(): Promise<void> {
    const err = validateBeforeRun()
    if (err) {
      setMessage({ type: 'err', text: err })
      return
    }
    setMessage(null)
    setOutputPath(null)
    void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { video: selectedModelId } })

    const effectiveDuration =
      inputMode === 'omni' && omniTaskType === 'edit'
        ? -1
        : clampVideoDurationSec(durationSec, params)
    const effectiveRatio =
      inputMode === 'omni' && (omniTaskType === 'edit' || omniTaskType === 'extend')
        ? 'adaptive'
        : aspectRatio

    await runTracked(() =>
      window.wanmeiAPI.aiGenerateVideo({
        providerId: providerId!,
        model,
        prompt: prompt.trim(),
        inputMode,
        imagePath:
          inputMode === 'first_frame' || inputMode === 'first_last_frame'
            ? imagePath || undefined
            : undefined,
        lastFramePath:
          inputMode === 'first_last_frame' ? lastFramePath || undefined : undefined,
        referenceImagePaths:
          inputMode === 'omni' && referenceImagePaths.length
            ? referenceImagePaths
            : undefined,
        referenceVideoPath:
          inputMode === 'omni' ? referenceVideoPath || undefined : undefined,
        referenceAudioPath:
          inputMode === 'omni' ? referenceAudioPath || undefined : undefined,
        omniReferenceTaskType: inputMode === 'omni' ? omniTaskType : undefined,
        durationSec: effectiveDuration,
        aspectRatio: effectiveRatio,
        resolution: params.resolutions?.length ? resolution : undefined,
        mode: params.modes?.length ? mode : undefined,
        outputDir: outputDir || undefined
      })
    )
  }

  return (
    <div>
      <PageHeader
        title="视频生成"
        description="文生 / 图生 / 全模态参考短视频。参数随所选模型切换。切页后任务继续，回来可接进度。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />
      <section className="panel">
        <div className="field">
          <label htmlFor="ai-vid-model">模型</label>
          <AiModelSelect
            id="ai-vid-model"
            value={selectedModelId}
            options={availableModels}
            disabled={busy}
            onChange={setSelectedModelId}
          />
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

        <AiVideoParamFields
          params={params}
          busy={busy}
          inputMode={inputMode}
          onInputModeChange={setInputMode}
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
          durationSec={durationSec}
          onDurationSecChange={setDurationSec}
          aspectRatio={aspectRatio}
          onAspectRatioChange={setAspectRatio}
          resolution={resolution}
          onResolutionChange={setResolution}
          mode={mode}
          onModeChange={setMode}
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
            <button type="button" className="btn btn--ghost" onClick={() => void cancelJob()}>
              取消
            </button>
          ) : null}
        </div>
        {busy ? (
          <>
            <ProgressBar value={percent} label={statusMsg || '生成中…'} />
            {statusMsg ? <p className="field-hint">{statusMsg}</p> : null}
            {jobId ? <p className="field-hint">任务 ID：{jobId}</p> : null}
          </>
        ) : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {outputPath ? (
          <div style={{ marginTop: 12 }}>
            <video controls src={toMediaSrc(outputPath)} style={{ maxWidth: '100%', maxHeight: 360 }} />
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

function applyVideoInput(
  input: Record<string, unknown>,
  setters: {
    setPrompt: (v: string) => void
    setImagePath: (v: string | null) => void
    setLastFramePath: (v: string | null) => void
    setReferenceImagePaths: (v: string[]) => void
    setReferenceVideoPath: (v: string | null) => void
    setReferenceAudioPath: (v: string | null) => void
    setDurationSec: (v: number) => void
    setAspectRatio: (v: string) => void
    setResolution: (v: string) => void
    setMode: (v: string) => void
    setInputMode: (v: AiVideoInputMode) => void
    setOmniTaskType: (v: AiVideoOmniTaskType) => void
    setOutputDir: (v: string) => void
    setSelectedModelId: (v: string) => void
  }
): void {
  if (typeof input.prompt === 'string') setters.setPrompt(input.prompt)
  if (typeof input.imagePath === 'string') setters.setImagePath(input.imagePath)
  if (typeof input.lastFramePath === 'string') setters.setLastFramePath(input.lastFramePath)
  if (Array.isArray(input.referenceImagePaths)) {
    setters.setReferenceImagePaths(
      input.referenceImagePaths.filter((x): x is string => typeof x === 'string')
    )
  }
  if (typeof input.referenceVideoPath === 'string') {
    setters.setReferenceVideoPath(input.referenceVideoPath)
  }
  if (typeof input.referenceAudioPath === 'string') {
    setters.setReferenceAudioPath(input.referenceAudioPath)
  }
  if (typeof input.durationSec === 'number') setters.setDurationSec(input.durationSec)
  if (typeof input.aspectRatio === 'string') setters.setAspectRatio(input.aspectRatio)
  if (typeof input.resolution === 'string') setters.setResolution(input.resolution)
  if (typeof input.mode === 'string') setters.setMode(input.mode)
  if (typeof input.inputMode === 'string') {
    setters.setInputMode(input.inputMode as AiVideoInputMode)
  } else if (typeof input.imagePath === 'string') {
    setters.setInputMode('first_frame')
  }
  if (typeof input.omniReferenceTaskType === 'string') {
    setters.setOmniTaskType(input.omniReferenceTaskType as AiVideoOmniTaskType)
  }
  if (typeof input.outputDir === 'string') setters.setOutputDir(input.outputDir)
  const modelId = modelIdFromInput(input)
  if (modelId) setters.setSelectedModelId(modelId)
}
