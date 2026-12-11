import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  estimateAiCost,
  estimateTokensFromText,
  formatAiCostEstimate
} from '../../../shared/ai-model-pricing'
import type { AiScriptTemplate } from '../../../shared/types'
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
import '../styles/components.css'

const TEMPLATE_LABEL: Record<AiScriptTemplate, string> = {
  outline: '大纲',
  shotlist: '分镜表',
  voiceover: '口播稿',
  full: '全案'
}

export function AiScriptPage(): React.JSX.Element {
  const navigate = useNavigate()
  const {
    availableModels,
    selectedModelId,
    setSelectedModelId,
    selectedOption,
    providerId,
    model,
    hasAnyKey
  } = useAiModels('chat')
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
  } = useAiConversations('script')

  const [template, setTemplate] = useState<AiScriptTemplate>('full')
  const [durationSec, setDurationSec] = useState(60)
  const [style, setStyle] = useState('')
  const [input, setInput] = useState('')
  const [paramsOpen, setParamsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const ensureConversation = useCallback(async () => {
    if (activeId && conversation) return conversation
    return createNew()
  }, [activeId, conversation, createNew])

  async function send(): Promise<void> {
    if (!providerId || !model || !input.trim()) {
      setMessage({ type: 'err', text: '请填写内容并选择模型' })
      return
    }
    setMessage(null)
    setBusy(true)
    setPercent(0)
    setStatusMsg('开始处理')
    const unsub = window.wanmeiAPI.onAiJobProgress((job) => {
      if (job.tool !== '/ai/script') return
      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')
    })
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { chat: selectedModelId } })
      const conv = await ensureConversation()
      await window.wanmeiAPI.aiSendConversationTurn({
        conversationId: conv.id,
        module: 'script',
        providerId,
        model,
        content: input.trim(),
        params: {
          template,
          durationSec,
          style: style.trim() || undefined
        }
      })
      setInput('')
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
    if (!window.confirm('确定删除该会话？消息将一并删除。')) return
    void remove(id)
  }

  const messages = conversation?.messages || []
  const SCRIPT_DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 300, 600]
  const durationOptions = Array.from(
    new Set([...SCRIPT_DURATION_OPTIONS, durationSec].filter((n) => n >= 15 && n <= 600))
  )
    .sort((a, b) => a - b)
    .map((sec) => ({ id: String(sec), label: `${sec}s` }))
  const costEstimate = useMemo(() => {
    const amount = estimateAiCost(selectedOption?.pricing, {
      tokens: estimateTokensFromText(input || '选题')
    })
    return formatAiCostEstimate(amount, selectedOption?.pricing)
  }, [selectedOption?.pricing, input])

  return (
    <AiConversationLayout
      title="视频脚本"
      description="会话式编写大纲、分镜或口播稿；同一会话内多轮修改会保留上下文。需配置 Chat API Key。"
      summaries={summaries}
      activeId={activeId}
      onSelect={setActiveId}
      onCreate={() => void createNew()}
      onRename={askRename}
      onDelete={askDelete}
      banner={<AiKeyGate hasAnyKey={hasAnyKey} />}
      composer={
        <AiComposerBox
          value={input}
          onChange={setInput}
          placeholder={
            messages.length
              ? '继续补充或修改，例如：改成更口语、加一句结尾 CTA…'
              : '输入选题，例如：办公室久坐拉伸 60 秒教程'
          }
          disabled={busy || !hasAnyKey}
          onSubmit={() => void send()}
          moduleLabel="脚本生成"
          modelChip={
            <AiModelSelect
              id="ai-script-model"
              value={selectedModelId}
              options={availableModels}
              disabled={busy}
              onChange={setSelectedModelId}
            />
          }
          barChips={
            <>
              <AiComposerChipSelect
                id="ai-script-tpl-chip"
                label={TEMPLATE_LABEL[template]}
                title="模板"
                value={template}
                options={(Object.keys(TEMPLATE_LABEL) as AiScriptTemplate[]).map((id) => ({
                  id,
                  label: TEMPLATE_LABEL[id]
                }))}
                disabled={busy}
                onChange={(id) => setTemplate(id as AiScriptTemplate)}
              />
              <AiComposerChipSelect
                id="ai-script-dur-chip"
                label={`${durationSec}s`}
                title="目标时长"
                value={String(durationSec)}
                options={durationOptions}
                disabled={busy}
                onChange={(id) => setDurationSec(Number(id) || 60)}
              />
            </>
          }
          moreDot={Boolean(style.trim())}
          paramsOpen={paramsOpen}
          onParamsOpenChange={setParamsOpen}
          costEstimate={costEstimate}
          costEstimateTitle={selectedOption?.pricing?.note}
          paramsPanel={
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
          }
          trailingActions={
            <>
              {busy && jobId ? (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void window.wanmeiAPI.aiCancelJob(jobId)}
                >
                  取消
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn--secondary"
                disabled={!messages.length}
                onClick={() => {
                  const last = [...messages].reverse().find((m) => m.generation?.markdown)
                  const t = last?.generation?.markdown || ''
                  if (t) void navigate('/ai/audio', { state: { text: t } })
                }}
              >
                送配音
              </button>
            </>
          }
          footerHint="Ctrl/⌘ + Enter 发送"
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
      historyPanel={<AiHistoryPanel tool="/ai/script" refreshKey={historyKey} />}
    >
      <AiConversationMessages
        messages={messages}
        busy={busy}
        statusMsg={statusMsg}
        percent={percent}
        onOpenPath={(p) => void window.wanmeiAPI.showItemInFolder(p)}
        footerActions={(m) =>
          m.generation?.markdown ? (
            <div className="ai-conv-media__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() =>
                  void navigator.clipboard.writeText(m.generation!.markdown!).then(() => {
                    setMessage({ type: 'ok', text: '已复制' })
                  })
                }
              >
                复制文案
              </button>
            </div>
          ) : null
        }
      />
    </AiConversationLayout>
  )
}
