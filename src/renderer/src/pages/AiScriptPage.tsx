import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  estimateAiCost,
  estimateTokensFromText,
  formatAiCostEstimate
} from '../../../shared/ai-model-pricing'
import type {
  AiConversationModule,
  AiScriptAudioTemplate,
  AiScriptImageTemplate,
  AiScriptTemplate
} from '../../../shared/types'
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

export type AiCopyPageKind = 'video' | 'image' | 'audio' | 'chat'

const VIDEO_TEMPLATE_LABEL: Record<AiScriptTemplate, string> = {
  outline: '大纲',
  shotlist: '分镜表',
  voiceover: '口播稿',
  full: '全案'
}

const IMAGE_TEMPLATE_LABEL: Record<AiScriptImageTemplate, string> = {
  prompt: '出图提示词',
  caption: '配文',
  series: '系列图文案'
}

const AUDIO_TEMPLATE_LABEL: Record<AiScriptAudioTemplate, string> = {
  podcast: '播客大纲',
  radio: '电台稿',
  tts: 'TTS 口播'
}

const KIND_CONFIG: Record<
  AiCopyPageKind,
  {
    module: AiConversationModule
    title: string
    description: string
    moduleLabel: string
    jobTool: string
    historyTool: string
    defaultTemplate?: string
    showDuration: boolean
    showStyle: boolean
    showTemplate: boolean
    handoff: 'audio' | 'image' | null
    placeholderEmpty: string
    placeholderFollow: string
  }
> = {
  video: {
    module: 'script',
    title: '视频脚本',
    description:
      '会话式编写大纲、分镜或口播稿；同一会话内多轮修改会保留上下文。需配置 Chat API Key。',
    moduleLabel: '脚本生成',
    jobTool: '/ai/script',
    historyTool: '/ai/script',
    defaultTemplate: 'full',
    showDuration: true,
    showStyle: true,
    showTemplate: true,
    handoff: 'audio',
    placeholderEmpty: '输入选题，例如：办公室久坐拉伸 60 秒教程',
    placeholderFollow: '继续补充或修改，例如：改成更口语、加一句结尾 CTA…'
  },
  image: {
    module: 'script_image',
    title: '图片脚本',
    description:
      '会话式编写出图提示词、配文或系列图文案；可送出图到图片生成。需配置 Chat API Key。',
    moduleLabel: '图片脚本',
    jobTool: '/ai/script-image',
    historyTool: '/ai/script-image',
    defaultTemplate: 'prompt',
    showDuration: false,
    showStyle: true,
    showTemplate: true,
    handoff: 'image',
    placeholderEmpty: '输入选题，例如：夏日冰饮产品主视觉',
    placeholderFollow: '继续修改，例如：更明亮、加负向提示、改成竖版构图…'
  },
  audio: {
    module: 'script_audio',
    title: '音频脚本',
    description:
      '会话式编写播客大纲、电台稿或 TTS 口播分段；可送配音。需配置 Chat API Key。',
    moduleLabel: '音频脚本',
    jobTool: '/ai/script-audio',
    historyTool: '/ai/script-audio',
    defaultTemplate: 'tts',
    showDuration: true,
    showStyle: true,
    showTemplate: true,
    handoff: 'audio',
    placeholderEmpty: '输入选题，例如：通勤减压播客第 3 期',
    placeholderFollow: '继续修改，例如：缩短到 3 分钟、语气更轻松…'
  },
  chat: {
    module: 'chat',
    title: '日常对话',
    description: '通用多轮对话；无固定脚本模板。需配置 Chat API Key。',
    moduleLabel: '日常对话',
    jobTool: '/ai/chat',
    historyTool: '/ai/chat',
    showDuration: false,
    showStyle: false,
    showTemplate: false,
    handoff: null,
    placeholderEmpty: '随便问问，或粘贴一段文字让我润色…',
    placeholderFollow: '继续追问或补充要求…'
  }
}

function templateLabelMap(
  kind: AiCopyPageKind
): Record<string, string> | null {
  if (kind === 'video') return VIDEO_TEMPLATE_LABEL
  if (kind === 'image') return IMAGE_TEMPLATE_LABEL
  if (kind === 'audio') return AUDIO_TEMPLATE_LABEL
  return null
}

export function AiScriptPage({ kind }: { kind: AiCopyPageKind }): React.JSX.Element {
  const navigate = useNavigate()
  const cfg = KIND_CONFIG[kind]
  const templateLabels = templateLabelMap(kind)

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
  } = useAiConversations(cfg.module)

  const [template, setTemplate] = useState(cfg.defaultTemplate || 'full')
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
      if (job.tool !== cfg.jobTool) return
      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')
    })
    try {
      void window.wanmeiAPI.setUserSettings({ aiDefaultModels: { chat: selectedModelId } })
      const conv = await ensureConversation()
      const params: Record<string, unknown> = {}
      if (cfg.showTemplate) params.template = template
      if (cfg.showDuration) params.durationSec = durationSec
      if (cfg.showStyle && style.trim()) params.style = style.trim()

      await window.wanmeiAPI.aiSendConversationTurn({
        conversationId: conv.id,
        module: cfg.module,
        providerId,
        model,
        content: input.trim(),
        params
      })
      setInput('')
      setParamsOpen(false)
      await reloadActive()
      await reloadList()
      setHistoryKey((k) => k + 1)
      setMessage({ type: 'ok', text: kind === 'chat' ? '已回复' : '已生成' })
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
      tokens: estimateTokensFromText(input || (kind === 'chat' ? '你好' : '选题'))
    })
    return formatAiCostEstimate(amount, selectedOption?.pricing)
  }, [selectedOption?.pricing, input, kind])

  const lastMarkdown = [...messages].reverse().find((m) => m.generation?.markdown)?.generation
    ?.markdown

  return (
    <AiConversationLayout
      title={cfg.title}
      description={cfg.description}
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
          placeholder={messages.length ? cfg.placeholderFollow : cfg.placeholderEmpty}
          disabled={busy || !hasAnyKey}
          onSubmit={() => void send()}
          moduleLabel={cfg.moduleLabel}
          modelChip={
            <AiModelSelect
              id={`ai-copy-${kind}-model`}
              value={selectedModelId}
              options={availableModels}
              disabled={busy}
              onChange={setSelectedModelId}
            />
          }
          barChips={
            <>
              {cfg.showTemplate && templateLabels ? (
                <AiComposerChipSelect
                  id={`ai-copy-${kind}-tpl-chip`}
                  label={templateLabels[template] || template}
                  title="模板"
                  value={template}
                  options={Object.keys(templateLabels).map((id) => ({
                    id,
                    label: templateLabels[id]
                  }))}
                  disabled={busy}
                  onChange={setTemplate}
                />
              ) : null}
              {cfg.showDuration ? (
                <AiComposerChipSelect
                  id={`ai-copy-${kind}-dur-chip`}
                  label={`${durationSec}s`}
                  title="目标时长"
                  value={String(durationSec)}
                  options={durationOptions}
                  disabled={busy}
                  onChange={(id) => setDurationSec(Number(id) || 60)}
                />
              ) : null}
            </>
          }
          moreDot={cfg.showStyle ? Boolean(style.trim()) : false}
          paramsOpen={paramsOpen}
          onParamsOpenChange={cfg.showStyle ? setParamsOpen : undefined}
          costEstimate={costEstimate}
          costEstimateTitle={selectedOption?.pricing?.note}
          paramsPanel={
            cfg.showStyle ? (
              <div className="field">
                <label htmlFor={`ai-copy-${kind}-style`}>风格（可选）</label>
                <input
                  id={`ai-copy-${kind}-style`}
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  placeholder="轻松口语 / 专业科普…"
                  disabled={busy}
                />
              </div>
            ) : null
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
              {cfg.handoff === 'audio' ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={!lastMarkdown}
                  onClick={() => {
                    if (lastMarkdown) void navigate('/ai/audio', { state: { text: lastMarkdown } })
                  }}
                >
                  送配音
                </button>
              ) : null}
              {cfg.handoff === 'image' ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={!lastMarkdown}
                  onClick={() => {
                    if (lastMarkdown)
                      void navigate('/ai/image', { state: { prompt: lastMarkdown } })
                  }}
                >
                  送出图
                </button>
              ) : null}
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
      historyPanel={<AiHistoryPanel tool={cfg.historyTool} refreshKey={historyKey} />}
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
