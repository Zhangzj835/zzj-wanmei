import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { AiScriptTemplate, TaskHistoryEntry } from '../../../shared/types'
import { AiHistoryPanel } from './ai/AiHistoryPanel'
import { AiKeyGate } from './ai/AiKeyGate'
import { historyOutputText, modelIdFromInput } from './ai/aiHistoryUtils'
import { useAiModels } from './ai/useAiModels'
import '../styles/components.css'

export function AiScriptPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { availableModels, selectedModelId, setSelectedModelId, providerId, model, hasAnyKey } =
    useAiModels('chat')
  const [topic, setTopic] = useState('')
  const [template, setTemplate] = useState<AiScriptTemplate>('full')
  const [durationSec, setDurationSec] = useState(60)
  const [style, setStyle] = useState('')
  const [extra, setExtra] = useState('')
  const [markdown, setMarkdown] = useState('')
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    return window.wanmeiAPI.onTaskProgress((p) => {
      if (jobId && p.taskId !== jobId) return
      setPercent(p.percent)
    })
  }, [jobId])

  function restore(entry: TaskHistoryEntry): void {
    const input = entry.input
    if (!input) return
    if (typeof input.topic === 'string') setTopic(input.topic)
    if (
      input.template === 'outline' ||
      input.template === 'shotlist' ||
      input.template === 'voiceover' ||
      input.template === 'full'
    ) {
      setTemplate(input.template)
    }
    if (typeof input.durationSec === 'number') setDurationSec(input.durationSec)
    if (typeof input.style === 'string') setStyle(input.style)
    if (typeof input.extra === 'string') setExtra(input.extra)
    const modelId = modelIdFromInput(input)
    if (modelId && availableModels.some((m) => m.id === modelId)) {
      setSelectedModelId(modelId)
    }
    const text = historyOutputText(entry.output)
    if (text) setMarkdown(text)
    if (typeof entry.output?.outputPath === 'string') setOutputPath(entry.output.outputPath)
    else if (entry.revealPath) setOutputPath(entry.revealPath)
    setMessage({ type: 'ok', text: '已从历史填入参数与结果' })
  }

  async function run(): Promise<void> {
    if (!providerId || !model || !topic.trim()) {
      setMessage({ type: 'err', text: '请填写选题并选择模型' })
      return
    }
    setBusy(true)
    setMessage(null)
    setPercent(0)
    setMarkdown('')
    setOutputPath(null)
    try {
      void window.wanmeiAPI.setUserSettings({
        aiDefaultModels: { chat: selectedModelId }
      })
      const result = await window.wanmeiAPI.aiGenerateScript({
        providerId,
        model,
        topic: topic.trim(),
        template,
        durationSec,
        style: style.trim() || undefined,
        extra: extra.trim() || undefined
      })
      setMarkdown(result.markdown)
      setOutputPath(result.outputPath || null)
      setMessage({ type: 'ok', text: '脚本已生成' })
      setPercent(100)
      setHistoryKey((k) => k + 1)
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
      setHistoryKey((k) => k + 1)
    } finally {
      setBusy(false)
      setJobId(null)
    }
  }

  async function copyText(): Promise<void> {
    if (!markdown) return
    await navigator.clipboard.writeText(markdown)
    setMessage({ type: 'ok', text: '已复制到剪贴板' })
  }

  function sendToDub(): void {
    const text = markdown || topic
    void navigate('/ai/audio', { state: { text } })
  }

  return (
    <div>
      <PageHeader
        title="AI 脚本编写"
        description="按选题生成大纲、分镜或口播稿。需在设置中配置 Chat 类 API Key。"
      />
      <AiKeyGate hasAnyKey={hasAnyKey} />

      <section className="panel">
        <div className="field">
          <label htmlFor="ai-script-model">模型</label>
          <select
            id="ai-script-model"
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
          <label htmlFor="ai-script-topic">选题</label>
          <input
            id="ai-script-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="例如：办公室久坐拉伸 60 秒教程"
            disabled={busy}
          />
        </div>
        <div className="field__row">
          <div className="field">
            <label htmlFor="ai-script-tpl">模板</label>
            <select
              id="ai-script-tpl"
              value={template}
              onChange={(e) => setTemplate(e.target.value as AiScriptTemplate)}
              disabled={busy}
            >
              <option value="outline">大纲</option>
              <option value="shotlist">分镜表</option>
              <option value="voiceover">口播稿</option>
              <option value="full">全案</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="ai-script-dur">目标时长（秒）</label>
            <input
              id="ai-script-dur"
              type="number"
              min={15}
              max={600}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
              disabled={busy}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="ai-script-style">风格（可选）</label>
          <input
            id="ai-script-style"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            placeholder="轻松口语 / 专业科普…"
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="ai-script-extra">补充要求</label>
          <textarea
            id="ai-script-extra"
            rows={3}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field__row">
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy || !hasAnyKey}
            onClick={() => void run()}
          >
            {busy ? '生成中…' : '生成脚本'}
          </button>
          {busy ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => jobId && void window.wanmeiAPI.aiCancelJob(jobId)}
            >
              取消
            </button>
          ) : null}
        </div>
        {busy ? <ProgressBar value={percent} label="生成中…" /> : null}
        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
      </section>

      {markdown ? (
        <section className="panel">
          <div className="field__row" style={{ justifyContent: 'space-between' }}>
            <h2 className="panel__title" style={{ margin: 0 }}>
              结果
            </h2>
            <div className="field__row">
              <button type="button" className="btn btn--secondary" onClick={() => void copyText()}>
                复制
              </button>
              <button type="button" className="btn btn--secondary" onClick={sendToDub}>
                送配音
              </button>
              {outputPath ? (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void window.wanmeiAPI.showItemInFolder(outputPath)}
                >
                  打开位置
                </button>
              ) : null}
            </div>
          </div>
          <pre className="ai-result-pre">{markdown}</pre>
        </section>
      ) : null}

      <AiHistoryPanel tool="/ai/script" refreshKey={historyKey} onRestore={restore} />
    </div>
  )
}
