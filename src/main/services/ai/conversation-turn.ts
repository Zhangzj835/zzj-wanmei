import { writeFileSync } from 'fs'
import type { IpcMainInvokeEvent } from 'electron'
import type {
  AiAudioGenerateRequest,
  AiConversation,
  AiConversationMessage,
  AiConversationModule,
  AiConversationTurnRequest,
  AiConversationTurnResult,
  AiImageGenerateRequest,
  AiProviderId,
  AiVideoGenerateRequest
} from '../../../shared/types'
import { resolveRoute } from './ai-router'
import { runAiJob } from './ai-job-runner'
import {
  catalogModelId,
  conversationToChatMessages,
  titleFromContent
} from './conversation-memory'
import {
  appendMessages,
  createMessage,
  getConversation,
  updateConversationMeta
} from './conversation-store'
import { generateAudio } from './generate-audio'
import { generateImages } from './generate-image'
import { generateVideo } from './generate-video'
import { buildAiOutputPath, resolveAiOutputDir } from './paths'
import { listModelsForCapabilitySync } from './providers'
import {
  asAudioScriptTemplate,
  asImageScriptTemplate,
  asVideoScriptTemplate,
  copyJobMeta,
  getCopySystemPrompt,
  isCopyConversationModule
} from './script'
import { AiError } from './types'

function resolveCopyTemplate(
  module: AiConversationModule,
  value: unknown
): string | undefined {
  if (module === 'chat') return undefined
  if (module === 'script_image') return asImageScriptTemplate(value)
  if (module === 'script_audio') return asAudioScriptTemplate(value)
  return asVideoScriptTemplate(value)
}

function resolveRewriteModel(
  req: AiConversationTurnRequest
): { providerId: AiProviderId; model: string } {
  if (req.rewriteProviderId && req.rewriteModel) {
    return { providerId: req.rewriteProviderId, model: req.rewriteModel }
  }
  const chats = listModelsForCapabilitySync('chat')
  const sameProvider = chats.find((m) => m.providerId === req.providerId)
  if (sameProvider) {
    return { providerId: sameProvider.providerId, model: catalogModelId(sameProvider.id) }
  }
  const first = chats[0]
  if (!first) {
    throw new AiError('没有可用的 Chat 模型用于改写提示词，请先配置 Chat API Key', 'UNSUPPORTED')
  }
  return { providerId: first.providerId, model: catalogModelId(first.id) }
}

async function rewriteMediaPrompt(options: {
  signal?: AbortSignal
  req: AiConversationTurnRequest
  conversation: AiConversation
  kind: 'image' | 'video' | 'audio'
  lastPrompt?: string
}): Promise<{ prompt: string; rewritten: boolean }> {
  const { signal, req, conversation, kind, lastPrompt } = options
  const priorAssistant = [...conversation.messages]
    .reverse()
    .find((m) => m.role === 'assistant' && !m.error)
  const isFirst = !priorAssistant

  if (isFirst) {
    return { prompt: req.content.trim(), rewritten: false }
  }

  const rewrite = resolveRewriteModel(req)
  const route = resolveRoute(rewrite.providerId, 'chat', signal)
  if (!route.provider.chat) {
    throw new AiError('改写提示词需要 Chat 能力', 'UNSUPPORTED')
  }

  const historyBits: string[] = []
  for (const m of conversation.messages.slice(-8)) {
    if (m.role === 'user') historyBits.push(`用户：${m.content}`)
    if (m.role === 'assistant') {
      const p = m.generation?.prompt
      historyBits.push(p ? `上次生成提示词：${p}` : `助手：${m.content.slice(0, 200)}`)
    }
  }

  const system =
    kind === 'image'
      ? `你是文生图提示词工程师。根据对话历史与用户最新修改意图，输出一条完整的图像生成提示词（仅输出提示词本身，不要解释）。保留主体与构图，按用户要求修改风格/光照/细节。`
      : kind === 'video'
        ? `你是文生视频提示词工程师。根据对话历史与用户最新修改意图，输出一条完整的视频生成提示词（仅输出提示词本身，不要解释）。保留主体与运动逻辑，按用户要求调整镜头/节奏/场景。`
        : `你是口播文案编辑。根据对话历史与用户最新修改意图，输出一段可直接用于 TTS 朗读的完整口播稿（仅输出口播正文，不要解释、不要标题）。保留原意，按用户要求调整语气、长度或措辞。`

  const user = [
    historyBits.join('\n'),
    lastPrompt ? `上一轮最终${kind === 'audio' ? '口播稿' : '提示词'}：${lastPrompt}` : '',
    `用户本轮要求：${req.content.trim()}`,
    kind === 'audio' ? '请输出改写后的完整口播稿：' : '请输出改写后的完整提示词：'
  ]
    .filter(Boolean)
    .join('\n\n')

  const result = await route.provider.chat(
    {
      providerId: rewrite.providerId,
      model: rewrite.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      temperature: 0.4
    },
    route.ctx
  )
  const prompt = result.text.trim().replace(/^["「]|["」]$/g, '')
  if (!prompt) throw new AiError(kind === 'audio' ? '口播稿改写结果为空' : '提示词改写结果为空', 'EMPTY_RESPONSE')
  return { prompt, rewritten: true }
}

function persistUserMessage(
  conversation: AiConversation,
  req: AiConversationTurnRequest,
  userMessage: AiConversationMessage,
  settingsPatch?: Record<string, unknown>
): AiConversation {
  return (
    appendMessages(conversation.id, [userMessage], {
      providerId: req.providerId,
      model: req.model,
      settings: { ...(conversation.settings || {}), ...(settingsPatch || {}) },
      title:
        conversation.messages.length === 0
          ? titleFromContent(req.content, conversation.title)
          : conversation.title
    }) || conversation
  )
}

async function runCopyTurn(
  event: IpcMainInvokeEvent | null,
  req: AiConversationTurnRequest,
  conversation: AiConversation,
  userMessage: AiConversationMessage
): Promise<AiConversationTurnResult> {
  const module = req.module
  const template = resolveCopyTemplate(module, req.params?.template ?? conversation.settings?.template)
  const durationSec =
    module === 'script' || module === 'script_audio'
      ? typeof req.params?.durationSec === 'number'
        ? req.params.durationSec
        : typeof conversation.settings?.durationSec === 'number'
          ? conversation.settings.durationSec
          : undefined
      : undefined
  const style =
    module !== 'chat'
      ? typeof req.params?.style === 'string'
        ? req.params.style
        : typeof conversation.settings?.style === 'string'
          ? conversation.settings.style
          : undefined
      : undefined

  const systemPrompt = getCopySystemPrompt(module, template)
  const job = copyJobMeta(module)
  const isFirst = conversation.messages.filter((m) => m.role === 'user').length === 0

  let userContent = req.content.trim()
  if (isFirst && module !== 'chat') {
    const parts = [
      `选题：${userContent}`,
      durationSec ? `目标时长：约 ${durationSec} 秒` : '',
      style ? `风格：${style}` : '',
      typeof req.params?.extra === 'string' && req.params.extra
        ? `补充要求：${req.params.extra}`
        : ''
    ].filter(Boolean)
    userContent = parts.join('\n')
  }

  const settingsPatch: Record<string, unknown> = {}
  if (template !== undefined) settingsPatch.template = template
  if (durationSec !== undefined) settingsPatch.durationSec = durationSec
  if (style !== undefined) settingsPatch.style = style

  const convBeforeAssistant = persistUserMessage(conversation, req, userMessage, settingsPatch)

  const chatMessages = conversationToChatMessages(
    { ...convBeforeAssistant, messages: convBeforeAssistant.messages.slice(0, -1) },
    systemPrompt,
    userContent
  )

  const { jobId, ...result } = await runAiJob({
    event,
    tool: job.tool,
    label: job.label,
    providerId: req.providerId,
    input: {
      conversationId: conversation.id,
      ...req.params,
      topic: req.content,
      template,
      module,
      providerId: req.providerId,
      model: req.model
    },
    work: async ({ signal, update }) => {
      update({
        percent: 15,
        message: module === 'chat' ? '正在回复…' : '正在生成文案…'
      })
      const route = resolveRoute(req.providerId, 'chat', signal)
      if (!route.provider.chat) {
        throw new AiError('该厂商不支持对话能力', 'UNSUPPORTED')
      }
      const chat = await route.provider.chat(
        {
          providerId: req.providerId,
          model: req.model,
          messages: chatMessages
        },
        route.ctx
      )
      update({ percent: 85, message: '整理输出…' })
      const markdown =
        isFirst && module !== 'chat'
          ? `# ${req.content.trim()}\n\n${chat.text.trim()}\n`
          : `${chat.text.trim()}\n`
      const dir = resolveAiOutputDir()
      const outputPath = buildAiOutputPath(dir, job.filePrefix, 'md')
      writeFileSync(outputPath, markdown, 'utf8')
      return {
        markdown,
        outputPath,
        model: chat.model,
        providerId: chat.providerId
      }
    }
  })

  const assistantMessage = createMessage({
    role: 'assistant',
    content: result.markdown.slice(0, 500),
    jobId,
    generation: {
      markdown: result.markdown,
      outputPath: result.outputPath,
      params: { template, durationSec, style, model: req.model, providerId: req.providerId }
    }
  })

  const conv =
    appendMessages(conversation.id, [assistantMessage]) ||
    getConversation(conversation.id) ||
    convBeforeAssistant

  return {
    conversationId: conversation.id,
    conversation: conv,
    userMessage,
    assistantMessage,
    jobId
  }
}

async function runImageTurn(
  event: IpcMainInvokeEvent | null,
  req: AiConversationTurnRequest,
  conversation: AiConversation,
  userMessage: AiConversationMessage
): Promise<AiConversationTurnResult> {
  const prior = [...conversation.messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.generation?.prompt)

  persistUserMessage(conversation, req, userMessage, req.params)

  const { prompt, rewritten } = await rewriteMediaPrompt({
    req,
    conversation,
    kind: 'image',
    lastPrompt: prior?.generation?.prompt
  })

  const params = { ...(conversation.settings || {}), ...(req.params || {}) }
  const attachmentPaths =
    req.attachments
      ?.filter((a) => a.kind === 'image')
      .map((a) => a.path)
      .filter(Boolean) || []
  const refFromParams = Array.isArray(params.referenceImagePaths)
    ? (params.referenceImagePaths as unknown[]).filter((p): p is string => typeof p === 'string')
    : []
  const referenceImagePaths = Array.from(new Set([...attachmentPaths, ...refFromParams]))

  const imageReq: AiImageGenerateRequest = {
    providerId: req.providerId,
    model: req.model,
    prompt,
    negativePrompt: typeof params.negativePrompt === 'string' ? params.negativePrompt : undefined,
    size: typeof params.size === 'string' ? params.size : undefined,
    n: typeof params.n === 'number' ? params.n : undefined,
    seed: typeof params.seed === 'number' ? params.seed : undefined,
    quality: typeof params.quality === 'string' ? params.quality : undefined,
    style: typeof params.style === 'string' ? params.style : undefined,
    referenceImagePaths: referenceImagePaths.length ? referenceImagePaths : undefined,
    refMode: typeof params.refMode === 'string' ? params.refMode : undefined,
    refStrength: typeof params.refStrength === 'number' ? params.refStrength : undefined,
    background:
      params.background === 'transparent' || params.background === 'opaque'
        ? params.background
        : undefined,
    outputDir: typeof params.outputDir === 'string' ? params.outputDir : undefined
  }

  // 在 input 中带上 conversationId，便于历史回溯
  const result = await generateImages(event, {
    ...imageReq
  })

  // generateImages 的 job input 不含 conversationId；通过 assistant 消息关联
  const assistantMessage = createMessage({
    role: 'assistant',
    content: rewritten ? '已按会话上下文改写出图' : '已生成图片',
    jobId: result.jobId,
    generation: {
      prompt,
      rewrittenFrom: rewritten ? req.content : undefined,
      outputPaths: result.outputPaths,
      outputPath: result.outputPaths[0],
      params: {
        ...imageReq,
        conversationId: conversation.id,
        model: req.model,
        providerId: req.providerId
      }
    }
  })

  const conv =
    appendMessages(conversation.id, [assistantMessage]) ||
    getConversation(conversation.id) ||
    conversation

  return {
    conversationId: conversation.id,
    conversation: conv,
    userMessage,
    assistantMessage,
    jobId: result.jobId
  }
}

async function runVideoTurn(
  event: IpcMainInvokeEvent | null,
  req: AiConversationTurnRequest,
  conversation: AiConversation,
  userMessage: AiConversationMessage
): Promise<AiConversationTurnResult> {
  const prior = [...conversation.messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.generation?.prompt)

  persistUserMessage(conversation, req, userMessage, req.params)

  const { prompt, rewritten } = await rewriteMediaPrompt({
    req,
    conversation,
    kind: 'video',
    lastPrompt: prior?.generation?.prompt
  })

  const params = { ...(conversation.settings || {}), ...(req.params || {}) }
  const imageAttachment = req.attachments?.find((a) => a.kind === 'image')?.path
  const videoAttachment = req.attachments?.find((a) => a.kind === 'video')?.path

  const videoReq: AiVideoGenerateRequest = {
    providerId: req.providerId,
    model: req.model,
    prompt,
    imagePath:
      typeof params.imagePath === 'string' ? params.imagePath : imageAttachment || undefined,
    lastFramePath: typeof params.lastFramePath === 'string' ? params.lastFramePath : undefined,
    referenceImagePaths: Array.isArray(params.referenceImagePaths)
      ? (params.referenceImagePaths as unknown[]).filter((p): p is string => typeof p === 'string')
      : undefined,
    referenceVideoPath:
      typeof params.referenceVideoPath === 'string'
        ? params.referenceVideoPath
        : videoAttachment || undefined,
    referenceAudioPath:
      typeof params.referenceAudioPath === 'string' ? params.referenceAudioPath : undefined,
    durationSec: typeof params.durationSec === 'number' ? params.durationSec : undefined,
    aspectRatio: typeof params.aspectRatio === 'string' ? params.aspectRatio : undefined,
    resolution: typeof params.resolution === 'string' ? params.resolution : undefined,
    mode: typeof params.mode === 'string' ? params.mode : undefined,
    inputMode:
      params.inputMode === 'text' ||
      params.inputMode === 'first_frame' ||
      params.inputMode === 'first_last_frame' ||
      params.inputMode === 'omni'
        ? params.inputMode
        : undefined,
    omniReferenceTaskType:
      params.omniReferenceTaskType === 'auto' ||
      params.omniReferenceTaskType === 'reference' ||
      params.omniReferenceTaskType === 'edit' ||
      params.omniReferenceTaskType === 'extend'
        ? params.omniReferenceTaskType
        : undefined,
    outputDir: typeof params.outputDir === 'string' ? params.outputDir : undefined
  }

  const result = await generateVideo(event, videoReq)

  const assistantMessage = createMessage({
    role: 'assistant',
    content: rewritten ? '已按会话上下文生成视频' : '已生成视频',
    jobId: result.jobId,
    generation: {
      prompt,
      rewrittenFrom: rewritten ? req.content : undefined,
      outputPath: result.outputPath,
      params: {
        ...videoReq,
        conversationId: conversation.id,
        model: req.model,
        providerId: req.providerId
      }
    }
  })

  const conv =
    appendMessages(conversation.id, [assistantMessage]) ||
    getConversation(conversation.id) ||
    conversation

  return {
    conversationId: conversation.id,
    conversation: conv,
    userMessage,
    assistantMessage,
    jobId: result.jobId
  }
}

async function runAudioTurn(
  event: IpcMainInvokeEvent | null,
  req: AiConversationTurnRequest,
  conversation: AiConversation,
  userMessage: AiConversationMessage
): Promise<AiConversationTurnResult> {
  const prior = [...conversation.messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.generation?.prompt)

  persistUserMessage(conversation, req, userMessage, req.params)

  const { prompt, rewritten } = await rewriteMediaPrompt({
    req,
    conversation,
    kind: 'audio',
    lastPrompt: prior?.generation?.prompt
  })

  const params = { ...(conversation.settings || {}), ...(req.params || {}) }
  const audioReq: AiAudioGenerateRequest = {
    providerId: req.providerId,
    model: req.model,
    text: prompt,
    voice: typeof params.voice === 'string' ? params.voice : undefined,
    speed: typeof params.speed === 'number' ? params.speed : undefined,
    format: params.format === 'wav' || params.format === 'mp3' ? params.format : undefined,
    outputDir: typeof params.outputDir === 'string' ? params.outputDir : undefined
  }

  const result = await generateAudio(event, audioReq)

  const assistantMessage = createMessage({
    role: 'assistant',
    content: rewritten ? '已按会话上下文改写口播并合成' : '已生成配音',
    jobId: result.jobId,
    generation: {
      prompt,
      rewrittenFrom: rewritten ? req.content : undefined,
      outputPath: result.outputPath,
      params: {
        ...audioReq,
        conversationId: conversation.id,
        model: req.model,
        providerId: req.providerId
      }
    }
  })

  const conv =
    appendMessages(conversation.id, [assistantMessage]) ||
    getConversation(conversation.id) ||
    conversation

  return {
    conversationId: conversation.id,
    conversation: conv,
    userMessage,
    assistantMessage,
    jobId: result.jobId
  }
}

export async function sendConversationTurn(
  event: IpcMainInvokeEvent | null,
  req: AiConversationTurnRequest
): Promise<AiConversationTurnResult> {
  const conversation = getConversation(req.conversationId)
  if (!conversation) {
    throw new AiError('会话不存在', 'INVALID_REQUEST')
  }
  if (conversation.module !== req.module) {
    throw new AiError('会话模块与请求不一致', 'INVALID_REQUEST')
  }
  if (!req.content.trim()) {
    throw new AiError('请输入内容', 'INVALID_REQUEST')
  }

  updateConversationMeta(req.conversationId, {
    providerId: req.providerId,
    model: req.model
  })

  const userMessage = createMessage({
    role: 'user',
    content: req.content.trim(),
    attachments: req.attachments
  })

  try {
    if (isCopyConversationModule(req.module)) {
      return await runCopyTurn(event, req, conversation, userMessage)
    }
    if (req.module === 'image') {
      return await runImageTurn(event, req, conversation, userMessage)
    }
    if (req.module === 'audio') {
      return await runAudioTurn(event, req, conversation, userMessage)
    }
    return await runVideoTurn(event, req, conversation, userMessage)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const latest = getConversation(req.conversationId)
    if (latest && latest.messages.some((m) => m.id === userMessage.id)) {
      appendMessages(req.conversationId, [
        createMessage({ role: 'assistant', content: message, error: message })
      ])
    } else {
      appendMessages(req.conversationId, [
        userMessage,
        createMessage({ role: 'assistant', content: message, error: message })
      ])
    }
    throw err
  }
}
