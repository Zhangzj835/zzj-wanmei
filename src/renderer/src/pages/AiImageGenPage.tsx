import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { TaskHistoryEntry } from '../../../shared/types'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

export function AiImageGenPage(): React.JSX.Element {
  const { availableModels, selectedModelId, setSelectedModelId, providerId, model, hasAnyKey } =
    useAiModels('image')
  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('')
  const [size, setSize] = useState('1024x1024')
  const [n, setN] = useState(1)
  const [outputDir, setOutputDir] = useState('')
  const [paths, setPaths] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onTaskProgress((p) => setPercent(p.percent))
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
    setBusy(true)
    setMessage(null)
    setPaths([])
    setPercent(0)
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { image: selectedModelId } })
      const result = await window.wanmeiAPI.aiGenerateImages({
        providerId,
        model,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim() || undefined,
        size,
        n,
        outputDir: outputDir || undefined
      })
      setPaths(result.outputPaths)
      setMessage({ type: 'ok', text: `已生成 ${result.outputPaths.length} 张` })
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
        title="AI 图片生成"
        description="文生图。支持通义万相、OpenAI Images、SiliconFlow 等（需配置对应 Key）。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />
      <section className="panel">
        <div className="field">
          <label htmlFor="ai-img-model">模型</label>
          <select
            id="ai-img-model"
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
          <label htmlFor="ai-img-prompt">提示词</label>
          <textarea
            id="ai-img-prompt"
            rows={4}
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
          <div className="field">
            <label htmlFor="ai-img-size">尺寸</label>
            <select id="ai-img-size" value={size} onChange={(e) => setSize(e.target.value)} disabled={busy}>
              <option value="1024x1024">1024×1024</option>
              <option value="1024x1792">1024×1792</option>
              <option value="1792x1024">1792×1024</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="ai-img-n">张数</label>
            <input
              id="ai-img-n"
              type="number"
              min={1}
              max={4}
              value={n}
              onChange={(e) => setN(Math.max(1, Math.min(4, Number(e.target.value) || 1)))}
              disabled={busy}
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
        <button
          type="button"
          className="btn btn--primary"
          disabled={busy || !hasAnyKey}
          onClick={() => void run()}
        >
          {busy ? '生成中…' : '生成图片'}
        </button>
        {busy ? <ProgressBar value={percent} label="生成中…" /> : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
      </section>
      {paths.length ? (
        <section className="panel">
          <h2 className="panel__title">结果</h2>
          <ul className="file-list">
            {paths.map((p) => (
              <li key={p} className="file-list__item">
                <div className="file-list__name">{p}</div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void window.wanmeiAPI.showItemInFolder(p)}
                >
                  打开位置
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <AiHistoryPanel tool="/ai/image" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
