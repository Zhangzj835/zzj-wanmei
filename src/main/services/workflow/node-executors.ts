import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'fs'
import { basename, join } from 'path'
import type { IpcMainInvokeEvent } from 'electron'
import type { AiScriptTemplate } from '../../../shared/types'
import type {
  WfImageNodeData,
  WfInputImageData,
  WfInputTextData,
  WfInputTopicData,
  WfInputVideoData,
  WfNode,
  WfScriptNodeData,
  WfShot,
  WfShotlistParseData,
  WfTtsNodeData,
  WfValidateNodeData,
  WfValidateRules,
  WfVideoNodeData,
  WfExportNodeData
} from '../../../shared/workflow-types'
import { generateScript } from '../ai/script'
import { generateImages } from '../ai/generate-image'
import { generateVideo } from '../ai/generate-video'
import { generateAudio } from '../ai/generate-audio'
import { concatVideos } from '../video-concat'
import { probeVideo } from '../video-probe'
import { parseShotlistMarkdown } from './shotlist-parse'
import { interpolateTemplate } from './interpolate'
import { resolveProviderModel } from './resolve-model'

export interface NodeExecContext {
  event: IpcMainInvokeEvent | null
  signal: AbortSignal
  outputDir: string
  inputs: Record<string, unknown>
  update: (partial: { percent?: number; message?: string; childJobIds?: string[] }) => void
}

export interface NodeExecResult {
  outputs: Record<string, unknown>
  ruleResults?: Array<{ rule: string; ok: boolean; detail?: string }>
  /** 规则过且需要人审时由 runner 处理 */
  needHumanApproval?: boolean
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && !!x)
  if (typeof v === 'string' && v) return [v]
  return []
}

function asShots(v: unknown): WfShot[] {
  if (!Array.isArray(v)) return []
  return v.filter((s) => s && typeof s === 'object' && typeof (s as WfShot).visual === 'string')
}

export async function executeWorkflowNode(
  node: WfNode,
  ctx: NodeExecContext
): Promise<NodeExecResult> {
  switch (node.type) {
    case 'input.topic':
      return execInputTopic(node, ctx)
    case 'input.text':
      return execInputText(node, ctx)
    case 'input.image':
      return execInputImage(node, ctx)
    case 'input.video':
      return execInputVideo(node, ctx)
    case 'ai.script':
      return execScript(node, ctx)
    case 'parse.shotlist':
      return execShotlist(node, ctx)
    case 'ai.image':
      return execImage(node, ctx)
    case 'ai.video':
      return execVideo(node, ctx)
    case 'ai.tts':
      return execTts(node, ctx)
    case 'media.concat':
      return execConcat(node, ctx)
    case 'qa.validate':
      return execValidate(node, ctx)
    case 'output.export':
      return execExport(node, ctx)
    default:
      throw new Error(`未实现的节点类型：${(node as WfNode).type}`)
  }
}

function execInputTopic(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfInputTopicData
  const topic = asString(ctx.inputs.topic) || asString(data.topic)
  if (!topic) throw new Error('请填写选题')
  ctx.update({ percent: 100, message: '选题已就绪' })
  return { outputs: { topic } }
}

function execInputText(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfInputTextData
  const text = asString(ctx.inputs.text) || asString(data.text)
  if (!text) throw new Error('请填写文本')
  return { outputs: { text } }
}

function execInputImage(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfInputImageData
  const image = asString(ctx.inputs.image) || asString(data.imagePath)
  if (!image || !existsSync(image)) throw new Error('请选择有效图片文件')
  return { outputs: { image } }
}

function execInputVideo(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfInputVideoData
  const video = asString(ctx.inputs.video) || asString(data.videoPath)
  if (!video || !existsSync(video)) throw new Error('请选择有效视频文件')
  return { outputs: { video, videos: [video] } }
}

async function execScript(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const data = node.data as WfScriptNodeData
  const topic = asString(ctx.inputs.topic)
  if (!topic) throw new Error('脚本节点需要选题输入')
  const { providerId, model } = resolveProviderModel('chat', data.providerId, data.model)
  ctx.update({ percent: 10, message: '生成脚本…' })
  const result = await generateScript(
    ctx.event,
    {
      providerId,
      model,
      topic,
      template: (data.template || 'shotlist') as AiScriptTemplate,
      durationSec: data.durationSec,
      style: data.style,
      extra: data.extra
    },
    true
  )
  // 复制到本 run 目录
  const outMd = join(ctx.outputDir, `script_${node.id}.md`)
  writeFileSync(outMd, result.markdown, 'utf8')
  ctx.update({ percent: 100, message: '脚本完成' })
  return { outputs: { markdown: result.markdown, path: outMd } }
}

function execShotlist(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfShotlistParseData
  if (data.shots?.length) {
    ctx.update({ percent: 100, message: `使用手改分镜 ${data.shots.length} 镜` })
    return { outputs: { shots: data.shots } }
  }
  const markdown = asString(ctx.inputs.markdown)
  if (!markdown) throw new Error('分镜拆分需要 markdown 输入')
  const shots = parseShotlistMarkdown(markdown)
  if (!shots.length) throw new Error('未能从脚本中解析出分镜')
  ctx.update({ percent: 100, message: `解析出 ${shots.length} 镜` })
  return { outputs: { shots } }
}

async function execImage(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const data = node.data as WfImageNodeData
  const { providerId, model } = resolveProviderModel('image', data.providerId, data.model)
  const shots = asShots(ctx.inputs.shots)
  const topic = asString(ctx.inputs.topic)
  const promptIn = asString(ctx.inputs.prompt)
  const skip = Boolean(data.skipOnItemFailure)
  const images: string[] = []
  const childJobIds: string[] = []

  const items: Array<{ prompt: string; shot?: WfShot }> =
    shots.length > 0
      ? shots.map((shot) => ({
          shot,
          prompt: interpolateTemplate(data.promptTemplate || '{{shot.visual}}', {
            shot,
            topic,
            text: promptIn,
            input: ctx.inputs
          })
        }))
      : [
          {
            prompt:
              promptIn ||
              interpolateTemplate(data.promptTemplate || '{{topic}}', {
                topic,
                text: promptIn,
                input: ctx.inputs
              })
          }
        ]

  if (!items[0]?.prompt) throw new Error('文生图缺少提示词或分镜')

  for (let i = 0; i < items.length; i++) {
    if (ctx.signal.aborted) throw new Error('任务已取消')
    const item = items[i]
    ctx.update({
      percent: Math.round((i / items.length) * 90),
      message: `生成图片 ${i + 1}/${items.length}…`,
      childJobIds
    })
    try {
      const result = await generateImages(ctx.event, {
        providerId,
        model,
        prompt: item.prompt,
        negativePrompt: data.negativePrompt,
        size: data.size,
        n: data.n || 1,
        outputDir: ctx.outputDir
      })
      if (result.jobId) childJobIds.push(result.jobId)
      images.push(...result.outputPaths)
    } catch (err) {
      if (!skip || items.length === 1) throw err
      ctx.update({
        message: `第 ${i + 1} 镜出图失败已跳过：${(err as Error).message}`
      })
    }
  }

  if (!images.length) throw new Error('未生成任何图片')
  ctx.update({ percent: 100, message: `已生成 ${images.length} 张图`, childJobIds })
  return { outputs: { image: images[0], images } }
}

async function execVideo(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const data = node.data as WfVideoNodeData
  const { providerId, model } = resolveProviderModel('video', data.providerId, data.model)
  const shots = asShots(ctx.inputs.shots)
  const images = asStringArray(ctx.inputs.images)
  const singleImage = asString(ctx.inputs.image)
  const topic = asString(ctx.inputs.topic)
  const promptIn = asString(ctx.inputs.prompt)
  const skip = Boolean(data.skipOnItemFailure)
  const videos: string[] = []
  const childJobIds: string[] = []

  type Item = { prompt: string; imagePath?: string; shot?: WfShot }
  const items: Item[] = []

  if (images.length || singleImage) {
    const list = images.length ? images : singleImage ? [singleImage] : []
    for (let i = 0; i < list.length; i++) {
      const shot = shots[i]
      items.push({
        shot,
        imagePath: list[i],
        prompt: interpolateTemplate(data.promptTemplate || '{{shot.visual}}', {
          shot,
          topic,
          text: promptIn,
          input: ctx.inputs
        }) || promptIn || shot?.visual || topic || 'cinematic motion'
      })
    }
  } else if (shots.length) {
    for (const shot of shots) {
      items.push({
        shot,
        prompt: interpolateTemplate(data.promptTemplate || '{{shot.visual}}', {
          shot,
          topic,
          input: ctx.inputs
        })
      })
    }
  } else {
    const prompt =
      promptIn ||
      interpolateTemplate(data.promptTemplate || '{{topic}}', { topic, input: ctx.inputs })
    if (!prompt) throw new Error('视频生成缺少提示词或图片')
    items.push({ prompt })
  }

  const inputMode = data.inputMode || (items.some((i) => i.imagePath) ? 'first_frame' : 'text')

  for (let i = 0; i < items.length; i++) {
    if (ctx.signal.aborted) throw new Error('任务已取消')
    const item = items[i]
    ctx.update({
      percent: Math.round((i / items.length) * 90),
      message: `生成视频 ${i + 1}/${items.length}…`,
      childJobIds
    })
    try {
      const result = await generateVideo(ctx.event, {
        providerId,
        model,
        prompt: item.prompt,
        imagePath: inputMode === 'first_frame' ? item.imagePath : undefined,
        inputMode: item.imagePath && inputMode === 'first_frame' ? 'first_frame' : 'text',
        durationSec: data.durationSec ?? item.shot?.durationSec,
        aspectRatio: data.aspectRatio,
        resolution: data.resolution,
        mode: data.mode,
        outputDir: ctx.outputDir
      })
      if (result.jobId) childJobIds.push(result.jobId)
      videos.push(result.outputPath)
    } catch (err) {
      if (!skip || items.length === 1) throw err
      ctx.update({
        message: `第 ${i + 1} 段视频失败已跳过：${(err as Error).message}`
      })
    }
  }

  if (!videos.length) throw new Error('未生成任何视频')
  ctx.update({ percent: 100, message: `已生成 ${videos.length} 段视频`, childJobIds })
  return { outputs: { video: videos[0], videos } }
}

async function execTts(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const data = node.data as WfTtsNodeData
  const { providerId, model } = resolveProviderModel('audio', data.providerId, data.model)
  const shots = asShots(ctx.inputs.shots)
  const textIn = asString(ctx.inputs.text)
  let text = textIn
  if (!text && shots.length) {
    text = shots
      .map((s) =>
        interpolateTemplate(data.textTemplate || '{{shot.voiceover}}', { shot: s, input: ctx.inputs })
      )
      .filter(Boolean)
      .join('\n')
  }
  if (!text) throw new Error('TTS 缺少文本')
  ctx.update({ percent: 20, message: '合成语音…' })
  const result = await generateAudio(ctx.event, {
    providerId,
    model,
    text,
    voice: data.voice,
    speed: data.speed,
    format: data.format || 'mp3',
    outputDir: ctx.outputDir
  })
  ctx.update({ percent: 100, message: '配音完成', childJobIds: [result.jobId] })
  return { outputs: { audio: result.outputPath } }
}

async function execConcat(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const videos = asStringArray(ctx.inputs.videos)
  if (videos.length === 0) {
    const one = asString(ctx.inputs.video)
    if (one) {
      return { outputs: { video: one, videos: [one] } }
    }
    throw new Error('拼接需要至少一段视频')
  }
  if (videos.length === 1) {
    return { outputs: { video: videos[0], videos } }
  }
  const outputPath = join(ctx.outputDir, `concat_${node.id}.mp4`)
  ctx.update({ percent: 10, message: '拼接视频…' })
  await concatVideos(
    { inputPaths: videos, outputPath },
    (p) => ctx.update({ percent: Math.min(95, 10 + Math.round(p * 0.85)) }),
    ctx.signal
  )
  ctx.update({ percent: 100, message: '拼接完成' })
  return { outputs: { video: outputPath, videos: [outputPath] } }
}

async function execValidate(node: WfNode, ctx: NodeExecContext): Promise<NodeExecResult> {
  const data = node.data as WfValidateNodeData
  const rules: WfValidateRules = data.rules || {}
  const videos = asStringArray(ctx.inputs.videos)
  const single = asString(ctx.inputs.video)
  const list = videos.length ? videos : single ? [single] : []
  if (!list.length) throw new Error('校验节点需要视频输入')

  const ruleResults: Array<{ rule: string; ok: boolean; detail?: string }> = []

  for (let i = 0; i < list.length; i++) {
    const path = list[i]
    ctx.update({ percent: Math.round(((i + 0.5) / list.length) * 80), message: `探测 ${basename(path)}…` })
    if (!existsSync(path)) {
      throw new Error(`视频不存在：${path}`)
    }
    const info = await probeVideo(path)
    const tag = list.length > 1 ? `[${i + 1}] ` : ''

    if (rules.minDurationSec != null) {
      const ok = info.duration >= rules.minDurationSec
      ruleResults.push({
        rule: `${tag}minDuration`,
        ok,
        detail: `时长 ${info.duration.toFixed(2)}s，要求 ≥ ${rules.minDurationSec}s`
      })
      if (!ok) throw new Error(ruleResults[ruleResults.length - 1].detail)
    }
    if (rules.maxDurationSec != null) {
      const ok = info.duration <= rules.maxDurationSec
      ruleResults.push({
        rule: `${tag}maxDuration`,
        ok,
        detail: `时长 ${info.duration.toFixed(2)}s，要求 ≤ ${rules.maxDurationSec}s`
      })
      if (!ok) throw new Error(ruleResults[ruleResults.length - 1].detail)
    }
    if (rules.minWidth != null) {
      const ok = info.width >= rules.minWidth
      ruleResults.push({
        rule: `${tag}minWidth`,
        ok,
        detail: `宽度 ${info.width}，要求 ≥ ${rules.minWidth}`
      })
      if (!ok) throw new Error(ruleResults[ruleResults.length - 1].detail)
    }
    if (rules.minHeight != null) {
      const ok = info.height >= rules.minHeight
      ruleResults.push({
        rule: `${tag}minHeight`,
        ok,
        detail: `高度 ${info.height}，要求 ≥ ${rules.minHeight}`
      })
      if (!ok) throw new Error(ruleResults[ruleResults.length - 1].detail)
    }
    if (rules.requireAudio) {
      const ok = Boolean(info.hasAudio)
      ruleResults.push({
        rule: `${tag}requireAudio`,
        ok,
        detail: ok ? '含音轨' : '缺少音轨'
      })
      if (!ok) throw new Error(`${tag}视频缺少音轨`)
    }
    // maxBlackRatio：首版占位记录，不阻断（波次 3 可增强）
    if (rules.maxBlackRatio != null) {
      ruleResults.push({
        rule: `${tag}maxBlackRatio`,
        ok: true,
        detail: '黑帧检测尚未启用，已跳过'
      })
    }
  }

  ctx.update({ percent: 100, message: '规则校验通过' })
  const needHuman = data.requireHumanApproval !== false
  return {
    outputs: { video: list[0], videos: list },
    ruleResults,
    needHumanApproval: needHuman
  }
}

function execExport(node: WfNode, ctx: NodeExecContext): NodeExecResult {
  const data = node.data as WfExportNodeData
  const targetDir = asString(data.targetDir) || ctx.outputDir
  if (!existsSync(targetDir)) mkdirSync(targetDir, { recursive: true })

  const copied: string[] = []
  const collect = [
    ...asStringArray(ctx.inputs.videos),
    ...asStringArray(ctx.inputs.images),
    asString(ctx.inputs.video),
    asString(ctx.inputs.image),
    asString(ctx.inputs.audio)
  ].filter((x): x is string => Boolean(x))

  for (const src of Array.from(new Set(collect))) {
    if (!existsSync(src)) continue
    const dest = join(targetDir, basename(src))
    if (src !== dest) copyFileSync(src, dest)
    copied.push(dest)
  }

  const markdown = asString(ctx.inputs.markdown)
  if (markdown) {
    const mdPath = join(targetDir, `export_${node.id}.md`)
    writeFileSync(mdPath, markdown, 'utf8')
    copied.push(mdPath)
  }

  if (!copied.length) throw new Error('导出节点没有可复制的产物')
  ctx.update({ percent: 100, message: `已导出 ${copied.length} 个文件` })
  const video = copied.find((p) => /\.(mp4|mov|webm|mkv)$/i.test(p))
  return {
    outputs: {
      path: targetDir,
      video: video || copied[0],
      files: copied
    }
  }
}
