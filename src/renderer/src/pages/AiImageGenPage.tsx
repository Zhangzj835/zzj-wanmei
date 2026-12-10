import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  clampImageCount,
  pickImageSize,
  resolveImageModelParams
} from '../../../shared/ai-image-params'
import type { AiImageModelParams, AiJob, TaskHistoryEntry } from '../../../shared/types'
import { AiModelSelect } from '../components/AiModelSelect'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { baseName } from '../utils/filePaths'
import { toMediaSrc } from '../utils/mediaSrc'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiImageParamFields } from './ai/AiImageParamFields'
import { AiKeyGate } from './ai/AiKeyGate'
import { AiModelInfoCard } from './ai/AiModelInfoCard'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiJobSession } from './ai/useAiJobSession'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

function pathsFromJob(job: AiJob): string[] {
  const out: string[] = []
  if (Array.isArray(job.output?.outputPaths)) {
    for (const p of job.output.outputPaths) {
      if (typeof p === 'string') out.push(p)
    }
  }
  if (!out.length && Array.isArray(job.outputPaths)) out.push(...job.outputPaths)
  if (!out.length && typeof job.output?.outputPath === 'string') out.push(job.output.outputPath)
  if (!out.length && job.outputPath) out.push(job.outputPath)
  return out
}

function applyImageInput(
  input: Record<string, unknown>,
  setters: {
    setPrompt: (v: string) => void
    setNegativePrompt: (v: string) => void
    setSize: (v: string) => void
    setN: (v: number) => void
    setSeed: (v: string) => void
    setQuality: (v: string) => void
    setStyle: (v: string) => void
    setReferenceImagePaths: (v: string[]) => void
    setRefMode: (v: string) => void
    setRefStrength: (v: number) => void
    setTransparentBackground: (v: boolean) => void
    setOutputDir: (v: string) => void
    setSelectedModelId: (v: string) => void
  }
): void {
  if (typeof input.prompt === 'string') setters.setPrompt(input.prompt)
  if (typeof input.negativePrompt === 'string') setters.setNegativePrompt(input.negativePrompt)
  if (typeof input.size === 'string') setters.setSize(input.size)
  if (typeof input.n === 'number') setters.setN(input.n)
  if (typeof input.seed === 'number') setters.setSeed(String(input.seed))
  if (typeof input.quality === 'string') setters.setQuality(input.quality)
  if (typeof input.style === 'string') setters.setStyle(input.style)
  if (typeof input.refMode === 'string') setters.setRefMode(input.refMode)
  if (typeof input.refStrength === 'number') setters.setRefStrength(input.refStrength)
  if (input.background === 'transparent') setters.setTransparentBackground(true)
  if (input.background === 'opaque') setters.setTransparentBackground(false)
  if (typeof input.outputDir === 'string') setters.setOutputDir(input.outputDir)

  const refs: string[] = []
  if (Array.isArray(input.referenceImagePaths)) {
    for (const p of input.referenceImagePaths) {
      if (typeof p === 'string') refs.push(p)
    }
  }
  if (typeof input.referenceImagePath === 'string' && input.referenceImagePath) {
    if (!refs.includes(input.referenceImagePath)) refs.push(input.referenceImagePath)
  }
  if (refs.length) setters.setReferenceImagePaths(refs)

  const modelId = modelIdFromInput(input)
  if (modelId) setters.setSelectedModelId(modelId)
}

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

  const params = useMemo(
    () => resolveImageModelParams(selectedOption?.params as AiImageModelParams | undefined),
    [selectedOption?.params]
  )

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
  const [paths, setPaths] = useState<string[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // 切换模型时钳制参数到声明范围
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

  const applyInput = useCallback(
    (input: Record<string, unknown>) => {
      applyImageInput(input, {
        setPrompt,
        setNegativePrompt,
        setSize,
        setN,
        setSeed,
        setQuality,
        setStyle,
        setReferenceImagePaths,
        setRefMode,
        setRefStrength,
        setTransparentBackground,
        setOutputDir,
        setSelectedModelId
      })
    },
    [setSelectedModelId]
  )

  const onSucceeded = useCallback((job: AiJob) => {
    const next = pathsFromJob(job)
    setPaths(next)
    setMessage({ type: 'ok', text: `已生成 ${next.length || 1} 张` })
  }, [])

  const onFailed = useCallback((job: AiJob) => {
    setMessage({ type: 'err', text: job.error || job.message || '图片生成失败' })
  }, [])

  const onResumed = useCallback((job: AiJob) => {
    setMessage({
      type: 'ok',
      text:
        job.status === 'queued' || job.status === 'running'
          ? '已接回进行中的图片任务'
          : '已恢复近期完成的图片任务'
    })
  }, [])

  const { busy, percent, statusMsg, jobId, historyKey, cancelJob, runTracked } = useAiJobSession(
    '/ai/image',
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
    applyImageInput(input, {
      setPrompt,
      setNegativePrompt,
      setSize,
      setN,
      setSeed,
      setQuality,
      setStyle,
      setReferenceImagePaths,
      setRefMode,
      setRefStrength,
      setTransparentBackground,
      setOutputDir,
      setSelectedModelId: (id) => {
        if (availableModels.some((m) => m.id === id)) setSelectedModelId(id)
      }
    })
    const outPaths: string[] = []
    if (Array.isArray(entry.output?.outputPaths)) {
      for (const p of entry.output.outputPaths) {
        if (typeof p === 'string') outPaths.push(p)
      }
    } else if (typeof entry.output?.outputPath === 'string') {
      outPaths.push(entry.output.outputPath)
    } else if (entry.revealPath) {
      outPaths.push(entry.revealPath)
    }
    setPaths(outPaths)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  async function run(): Promise<void> {
    if (!providerId || !model || !prompt.trim()) {
      setMessage({ type: 'err', text: '请填写提示词并选择模型' })
      return
    }
    setMessage(null)
    setPaths([])
    void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { image: selectedModelId } })

    const seedNum = seed.trim() === '' ? undefined : Number(seed)
    const maxRefs = params.maxReferenceImages ?? 0

    await runTracked(() =>
      window.wanmeiAPI.aiGenerateImages({
        providerId,
        model,
        prompt: prompt.trim(),
        negativePrompt:
          params.negativePrompt !== false && negativePrompt.trim()
            ? negativePrompt.trim()
            : undefined,
        size: pickImageSize(size, params),
        n: clampImageCount(n, params),
        seed: Number.isFinite(seedNum) ? seedNum : undefined,
        quality: params.qualities?.length ? quality : undefined,
        style: params.styles?.length ? style || undefined : undefined,
        referenceImagePaths: maxRefs > 0 ? referenceImagePaths.slice(0, maxRefs) : undefined,
        refMode: maxRefs > 0 && params.refModes?.length ? refMode : undefined,
        refStrength:
          maxRefs > 0 && params.refModes?.length && referenceImagePaths.length
            ? refStrength
            : undefined,
        background:
          params.transparentBackground && transparentBackground ? 'transparent' : undefined,
        outputDir: outputDir || undefined
      })
    )
  }

  return (
    <div>
      <PageHeader
        title="图片生成"
        description="文生图。按厂商与模型动态适配尺寸、张数、参考图等参数。切页后任务继续，回来可接进度。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />

      <section className="panel">
        <div className="field">
          <label htmlFor="ai-img-model">模型</label>
          <AiModelSelect
            id="ai-img-model"
            value={selectedModelId}
            options={availableModels}
            disabled={busy}
            onChange={setSelectedModelId}
          />
          <AiModelInfoCard
            description={selectedOption?.description}
            features={selectedOption?.features}
          />
        </div>
        <div className="field">
          <label htmlFor="ai-img-prompt">提示词</label>
          <textarea
            id="ai-img-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={busy}
            placeholder="描述你想生成的画面…"
          />
        </div>

        <AiImageParamFields
          params={params}
          busy={busy}
          negativePrompt={negativePrompt}
          onNegativePromptChange={setNegativePrompt}
          size={size}
          onSizeChange={setSize}
          n={n}
          onNChange={setN}
          seed={seed}
          onSeedChange={setSeed}
          quality={quality}
          onQualityChange={setQuality}
          style={style}
          onStyleChange={setStyle}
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
        <div className="field__row">
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy || !hasAnyKey}
            onClick={() => void run()}
          >
            {busy ? '生成中…' : '生成图片'}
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
      </section>
      {paths.length ? (
        <section className="panel">
          <div className="field__row" style={{ justifyContent: 'space-between' }}>
            <h2 className="panel__title" style={{ margin: 0 }}>
              结果
            </h2>
            <span className="field-hint" style={{ margin: 0 }}>
              共 {paths.length} 张
            </span>
          </div>
          <div className="ai-image-results">
            {paths.map((p, index) => (
              <figure key={p} className="ai-image-result">
                <img
                  className="ai-image-result__img"
                  src={toMediaSrc(p)}
                  alt={`生成图 ${index + 1}`}
                />
                <div className="ai-image-result__actions">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() =>
                      void window.wanmeiAPI
                        .exportFile(p, baseName(p))
                        .then((dest) => {
                          if (dest) {
                            setMessage({ type: 'ok', text: `已导出：${baseName(dest)}` })
                          }
                        })
                        .catch((err: unknown) => {
                          setMessage({
                            type: 'err',
                            text: err instanceof Error ? err.message : String(err)
                          })
                        })
                    }
                  >
                    导出图片
                  </button>
                </div>
              </figure>
            ))}
          </div>
        </section>
      ) : null}
      <AiHistoryPanel tool="/ai/image" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
