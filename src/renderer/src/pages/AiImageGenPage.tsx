import { useCallback, useEffect, useState } from 'react'
import { AiModelSelect } from '../components/AiModelSelect'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { AiJob, TaskHistoryEntry } from '../../../shared/types'
import { baseName } from '../utils/filePaths'
import { toMediaSrc } from '../utils/mediaSrc'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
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

export function AiImageGenPage(): React.JSX.Element {
  const { availableModels, selectedModelId, setSelectedModelId, providerId, model, hasAnyKey } =
    useAiModels('image')
  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('')
  const [size, setSize] = useState('1024x1024')
  const [n, setN] = useState(1)
  const [outputDir, setOutputDir] = useState('')
  const [paths, setPaths] = useState<string[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const applyInput = useCallback(
    (input: Record<string, unknown>) => {
      if (typeof input.prompt === 'string') setPrompt(input.prompt)
      if (typeof input.negativePrompt === 'string') setNegativePrompt(input.negativePrompt)
      if (typeof input.size === 'string') setSize(input.size)
      if (typeof input.n === 'number') setN(input.n)
      if (typeof input.outputDir === 'string') setOutputDir(input.outputDir)
      const modelId = modelIdFromInput(input)
      if (modelId) setSelectedModelId(modelId)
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
    if (typeof input.prompt === 'string') setPrompt(input.prompt)
    if (typeof input.negativePrompt === 'string') setNegativePrompt(input.negativePrompt)
    if (typeof input.size === 'string') setSize(input.size)
    if (typeof input.n === 'number') setN(input.n)
    if (typeof input.outputDir === 'string') setOutputDir(input.outputDir)
    const modelId = modelIdFromInput(input)
    if (modelId && availableModels.some((m) => m.id === modelId)) {
      setSelectedModelId(modelId)
    }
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
    await runTracked(() =>
      window.wanmeiAPI.aiGenerateImages({
        providerId,
        model,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim() || undefined,
        size,
        n,
        outputDir: outputDir || undefined
      })
    )
  }

  return (
    <div>
      <PageHeader
        title="图片生成"
        description="文生图。支持通义万相、OpenAI Images、SiliconFlow、火山方舟 Seedream。切页后任务继续，回来可接进度。"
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
        </div>
        <div className="field">
          <label htmlFor="ai-img-prompt">提示词</label>
          <textarea
            id="ai-img-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="ai-img-neg">负面提示（可选）</label>
          <input
            id="ai-img-neg"
            value={negativePrompt}
            onChange={(e) => setNegativePrompt(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field__row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-img-size">尺寸</label>
            <select id="ai-img-size" value={size} onChange={(e) => setSize(e.target.value)} disabled={busy}>
              <option value="1024x1024">1024×1024</option>
              <option value="1792x1024">1792×1024</option>
              <option value="1024x1792">1024×1792</option>
            </select>
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-img-n">张数</label>
            <input
              id="ai-img-n"
              type="number"
              min={1}
              max={4}
              value={n}
              disabled={busy}
              onChange={(e) => setN(Math.min(4, Math.max(1, Number(e.target.value) || 1)))}
            />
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
