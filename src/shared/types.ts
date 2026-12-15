export interface VideoInfo {
  path: string
  width: number
  height: number
  duration: number
  codec: string
  format: string
  size: number
  /** 是否含可播放视频流（不含封面图） */
  hasVideo: boolean
  hasAudio: boolean
  audioCodec?: string
  /** 平均帧率 */
  fps: number
  /** 估算总帧数 */
  frameCount: number
}

export type AudioFormat = 'mp3' | 'm4a' | 'wav'

export interface ExtractAudioOptions {
  inputPath: string
  outputPath: string
  format: AudioFormat
  /** 音频码率 kbps，wav 忽略；默认 192 */
  bitrateKbps?: number
}

export interface ExtractAudioResult {
  outputPath: string
  sizeAfter: number
}

export interface RemoveAudioOptions {
  inputPath: string
  outputPath: string
}

export interface RemoveAudioResult {
  outputPath: string
  sizeBefore: number
  sizeAfter: number
}

export interface TrimOptions {
  inputPath: string
  outputPath: string
  /** 起始秒 */
  startSec: number
  /** 结束秒；须大于 startSec */
  endSec: number
  /** true 时重编码精确裁切；false 时流复制（切点在关键帧） */
  precise?: boolean
}

export interface TrimResult {
  outputPath: string
  duration: number
  sizeAfter: number
}

export type ConvertFormat = 'mp4' | 'mov' | 'mkv' | 'webm' | 'avi'

export interface ConvertOptions {
  inputPath: string
  outputPath: string
  format: ConvertFormat
  /** 优先流复制；失败或不兼容时自动重编码 */
  preferCopy?: boolean
}

export interface ConvertResult {
  outputPath: string
  copied: boolean
  sizeAfter: number
}

export type ThumbnailMode = 'cover' | 'interval'

export interface ThumbnailOptions {
  inputPath: string
  /** cover：单张图片路径；interval：输出目录 */
  outputPath: string
  mode: ThumbnailMode
  /** cover 模式截取时间（秒），默认 1 */
  timeSec?: number
  /** interval 模式间隔秒数，默认 5 */
  intervalSec?: number
  imageFormat?: 'jpg' | 'png'
}

export interface ThumbnailResult {
  outputPath: string
  /** 实际生成的图片路径列表 */
  files: string[]
  count: number
}

/** ---------- 视频第二波：画面 / 拼接 ---------- */

/** ratio：按比例居中裁剪；custom：指定像素区域 */
export type VideoCropMode = 'ratio' | 'custom'

export type VideoCropRatio = '1:1' | '4:3' | '3:4' | '16:9' | '9:16' | '3:2' | '2:3'

export interface VideoCropOptions {
  inputPath: string
  outputPath: string
  mode: VideoCropMode
  ratio?: VideoCropRatio
  left?: number
  top?: number
  width?: number
  height?: number
}

export interface VideoCropResult {
  outputPath: string
  sizeAfter: number
  width: number
  height: number
}

export type VideoRotateAngle = 0 | 90 | 180 | 270

export interface VideoRotateOptions {
  inputPath: string
  outputPath: string
  angle: VideoRotateAngle
  flipHorizontal?: boolean
  flipVertical?: boolean
  /** 重编码时按元数据摆正并清除旋转标签 */
  fixOrientation?: boolean
}

export interface VideoRotateResult {
  outputPath: string
  sizeAfter: number
}

export interface VideoConcatOptions {
  inputPaths: string[]
  outputPath: string
}

export interface VideoConcatResult {
  outputPath: string
  sizeAfter: number
  duration: number
}

export type WatermarkPosition =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br'

export type VideoWatermarkKind = 'text' | 'image'

export interface VideoWatermarkOptions {
  inputPath: string
  outputPath: string
  kind: VideoWatermarkKind
  /** text 模式 */
  text?: string
  fontSize?: number
  color?: string
  /** image 模式 */
  imagePath?: string
  /** Logo 宽度占画面宽度百分比，默认 20 */
  scalePercent?: number
  position: WatermarkPosition
  /** 0–1 */
  opacity: number
  /** 边距像素，默认 16 */
  margin?: number
}

export interface VideoWatermarkResult {
  outputPath: string
  sizeAfter: number
}

export interface VideoGifOptions {
  inputPath: string
  outputPath: string
  startSec: number
  endSec: number
  /** 默认 10 */
  fps?: number
  /** 最长边像素，默认 480；0 表示不缩放 */
  maxEdge?: number
}

export interface VideoGifResult {
  outputPath: string
  sizeAfter: number
  duration: number
}

/** AI 凭证路由：自备 Key 优先，或登录账号代理优先 */
export type AiCredentialMode = 'preferUserKey' | 'preferAccount'

/** 用户本地设置（不依赖登录） */
export interface UserSettings {
  /** 默认输出目录；空表示各工具仍输出到源文件旁 */
  defaultOutputDir: string
  /** 有 GPU 时是否默认勾选 GPU */
  preferGpu: boolean
  /** AI 凭证路由偏好 */
  aiCredentialMode: AiCredentialMode
  /** 各能力默认模型 id（provider:model） */
  aiDefaultModels: Partial<Record<AiCapability, string>>
}

export interface TaskHistoryEntry {
  id: string
  tool: string
  label: string
  startedAt: number
  finishedAt: number
  successCount: number
  failCount: number
  /** 首个成功输出路径，便于打开位置 */
  revealPath?: string
  /** AI 等任务的请求侧数据（提示词、参数等，可 JSON 序列化） */
  input?: Record<string, unknown>
  /** AI 等任务的结果侧数据（文本、输出路径等，可 JSON 序列化） */
  output?: Record<string, unknown>
  /** 失败时的错误摘要 */
  error?: string
}

/** fixedWidth：固定宽度，高度按原比例；exact：宽高都按设定值 */
export type ScaleMode = 'fixedWidth' | 'exact'

export interface ResolutionOptions {
  inputPath: string
  outputPath: string
  width: number
  height: number
  scaleMode: ScaleMode
  /** 有可用 GPU 编码器时默认 true */
  useGpu: boolean
  /** 输出最大体积（MB）；改分辨率后若超限则继续压缩。0/undefined 表示不限制 */
  maxSizeMB?: number
}

export interface CompressOptions {
  inputPath: string
  outputPath: string
  /** 目标最大体积（MB）；与 crf 二选一，优先 maxSizeMB */
  maxSizeMB?: number
  /** 质量模式 CRF，默认 28；仅在未设 maxSizeMB 时生效 */
  crf?: number
  useGpu: boolean
}

export interface CompressResult {
  outputPath: string
  sizeBefore: number
  sizeAfter: number
  compressed: boolean
  encoder: string
}

export interface GpuCapabilities {
  hasGpu: boolean
  gpuNames: string[]
  ffmpegSupportsHw: boolean
  preferredEncoder: string | null
  preferredHwaccel: string | null
  recommendGpu: boolean
  summary: string
}

/** metadata：仅改元数据流复制；dropFrames：均匀抽掉若干帧并重编码 */
export type CloneMode = 'metadata' | 'dropFrames'

export interface CloneOptions {
  inputPath: string
  outputPath: string
  mode?: CloneMode
  /** 抽帧数量（丢弃帧数）；仅 dropFrames 模式，默认按推荐值 */
  dropFrameCount?: number
  /** 抽帧重编码时是否优先 GPU */
  useGpu?: boolean
}

export interface CloneResult {
  outputPath: string
  md5Before: string
  md5After: string
  mode: CloneMode
  /** 实际丢弃的帧数（仅 dropFrames） */
  droppedFrames?: number
}

/**
 * 根据总帧数推荐抽取（丢弃）数量：约 0.8%，限制在 3–50。
 */
export function recommendDropFrameCount(frameCount: number): number {
  if (!Number.isFinite(frameCount) || frameCount <= 0) return 5
  return Math.max(3, Math.min(50, Math.round(frameCount * 0.008)))
}

export interface BatchItemResult {
  inputPath: string
  outputPath?: string
  ok: boolean
  error?: string
  md5Before?: string
  md5After?: string
  sizeBefore?: number
  sizeAfter?: number
  compressed?: boolean
}

export interface BatchResult {
  taskId: string
  results: BatchItemResult[]
  successCount: number
  failCount: number
}

export interface TaskProgress {
  taskId: string
  percent: number
  time?: string
  status: 'running' | 'done' | 'error' | 'cancelled'
  message?: string
  currentIndex?: number
  total?: number
  currentFile?: string
}

export interface AuthSession {
  authenticated: boolean
  userId: string | null
  displayName: string
  mode: 'guest' | 'online'
  /** 登录后访问自建后端的 Bearer token；guest 为 null */
  accessToken: string | null
  /** 头像 URL（后端绝对地址） */
  avatarUrl?: string | null
  /** 积分余额 */
  balance?: number | null
}

/** 后端 /v1/me 资料 */
export interface AccountProfile {
  userId: string
  username: string
  displayName: string
  avatarUrl: string | null
  balance: number
  role: string
  status: string
}

export interface AppConfig {
  apiBaseUrl: string
}

// ——— AI 能力层 ———

export type AiProviderId =
  | 'openai'
  | 'deepseek'
  | 'dashscope'
  | 'siliconflow'
  | 'kling'
  | 'volcengine'
  | 'wanmei'
  | 'local'

/** 本地 ONNX 生图型号 */
export type LocalImageModelId =
  | 'sd-turbo'
  | 'sd-1.5-fp16'
  | 'realistic-vision-v6'
  | 'epicrealism'

export interface LocalImageModelStatus {
  id: LocalImageModelId
  label: string
  ready: boolean
  path: string
  sizeBytes: number
  expectedBytes: number
  supportsImg2Img: boolean
  /** 简要说明（体积 / 能力） */
  description?: string
}

export interface LocalImageCatalogStatus {
  models: LocalImageModelStatus[]
}

export type AiCapability = 'chat' | 'image' | 'audio' | 'video' | 'inpaint'

export type AiJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export interface AiProviderStatus {
  id: AiProviderId
  label: string
  capabilities: AiCapability[]
  configured: boolean
  /** 仅在已配置时可能有掩码提示，永不回完整 Key */
  keyHint?: string
}

/** 视频生成输入模式（文生 / 首帧 / 首尾帧 / 全模态参考） */
export type AiVideoInputMode = 'text' | 'first_frame' | 'first_last_frame' | 'omni'

/** 火山 Seedance 全模态子任务 */
export type AiVideoOmniTaskType = 'auto' | 'reference' | 'edit' | 'extend'

/** 视频模型能力声明（驱动 UI + 提交校验） */
export interface AiVideoModelParams {
  durationSec: { min: number; max: number; default: number; allowAuto?: boolean }
  aspectRatios: string[]
  /** 如 480p / 720p；可灵旧 API 用 modes 代替 */
  resolutions?: string[]
  modes?: Array<{ id: string; label: string }>
  refs: {
    firstFrame?: boolean
    lastFrame?: boolean
    referenceImage?: boolean
    referenceVideo?: boolean
    referenceAudio?: boolean
    /** 全模态参考图上限，默认 4 */
    maxReferenceImages?: number
  }
  omniTaskTypes?: AiVideoOmniTaskType[]
  inputModes: AiVideoInputMode[]
}

/** 文生图尺寸选项（id 为提交给 API 的值） */
export interface AiImageSizeOption {
  id: string
  label: string
}

/** 图片模型能力声明（驱动文生图 UI + 提交参数） */
export interface AiImageModelParams {
  sizes: AiImageSizeOption[]
  defaultSize: string
  n: { min: number; max: number; default: number }
  negativePrompt?: boolean
  seed?: boolean
  /** 参考图上限；缺省或不大于 0 表示不支持 */
  maxReferenceImages?: number
  /** OpenAI DALL·E quality 等 */
  qualities?: Array<{ id: string; label: string }>
  /** DALL·E style / 万相 style 等 */
  styles?: Array<{ id: string; label: string }>
  /** 万相垫图模式 */
  refModes?: Array<{ id: string; label: string }>
  /** Seedream 5.5 透明背景 */
  transparentBackground?: boolean
  /**
   * 请求体尺寸字段名。SiliconFlow 用 image_size，其余多为 size。
   * @default 'size'
   */
  sizeField?: 'size' | 'image_size'
}

/** 厂商公开价 / 账号积分 的计费单位 */
export type AiPriceUnitType =
  | 'per_1k_tokens'
  | 'per_image'
  | 'per_request'
  | 'per_second_video'
  | 'per_1k_chars'

export interface AiModelPricing {
  /** 单价数值（CNY 元 或 积分） */
  unitPrice: number
  unitType: AiPriceUnitType
  currency: 'CNY' | 'credits'
  /** video：mode id → 相对单价倍率（缺省 1） */
  modeMultiplier?: Record<string, number>
  /** video：resolution → 相对单价倍率 */
  resolutionMultiplier?: Record<string, number>
  /** image：quality id → 相对单价倍率 */
  qualityMultiplier?: Record<string, number>
  /** 备注（悬停提示） */
  note?: string
}

export interface AiModelOption {
  id: string
  label: string
  providerId: AiProviderId
  capability: AiCapability
  /** video / image：分型号参数声明 */
  params?: AiVideoModelParams | AiImageModelParams
  /** 模型简介（选中后展示） */
  description?: string
  /** 能力要点（选中后展示） */
  features?: string[]
  /** 预估花费用的单价（自备 Key 为公开价；账号代理为积分） */
  pricing?: AiModelPricing
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiChatRequest {
  providerId: AiProviderId
  model: string
  messages: AiChatMessage[]
  temperature?: number
  stream?: boolean
}

export interface AiChatResult {
  text: string
  model: string
  providerId: AiProviderId
}

/** 文案 / 图片 / 视频 / 配音会话模块（互不混聊） */
export type AiConversationModule =
  | 'script'
  | 'script_image'
  | 'script_audio'
  | 'chat'
  | 'image'
  | 'video'
  | 'audio'

export interface AiConversationAttachment {
  kind: 'image' | 'video' | 'audio' | 'file'
  path: string
}

/** 本轮实际提交给生成 API 的快照 */
export interface AiConversationGeneration {
  prompt?: string
  params?: Record<string, unknown>
  markdown?: string
  outputPaths?: string[]
  outputPath?: string
  /** 图/视频：改写前的用户原话 */
  rewrittenFrom?: string
}

export interface AiConversationMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt: number
  attachments?: AiConversationAttachment[]
  generation?: AiConversationGeneration
  jobId?: string
  error?: string
}

export interface AiConversation {
  id: string
  module: AiConversationModule
  title: string
  createdAt: number
  updatedAt: number
  providerId?: AiProviderId
  model?: string
  /** 会话级默认参数（模板、尺寸等） */
  settings?: Record<string, unknown>
  messages: AiConversationMessage[]
}

export interface AiConversationSummary {
  id: string
  module: AiConversationModule
  title: string
  createdAt: number
  updatedAt: number
  messageCount: number
  preview?: string
}

export interface AiConversationCreateRequest {
  module: AiConversationModule
  title?: string
  providerId?: AiProviderId
  model?: string
  settings?: Record<string, unknown>
}

export interface AiConversationTurnRequest {
  conversationId: string
  module: AiConversationModule
  providerId: AiProviderId
  model: string
  /** 用户本轮自然语言 */
  content: string
  attachments?: AiConversationAttachment[]
  /** 模块参数：script 模板/时长；image/video 尺寸比例等 */
  params?: Record<string, unknown>
  /** 图/视频改写用的 Chat 模型；缺省用同厂商默认 chat 或本请求旁路 */
  rewriteProviderId?: AiProviderId
  rewriteModel?: string
}

export interface AiConversationTurnResult {
  conversationId: string
  conversation: AiConversation
  userMessage: AiConversationMessage
  assistantMessage: AiConversationMessage
  jobId?: string
}

/** 视频脚本文案模板 */
export type AiScriptTemplate = 'outline' | 'shotlist' | 'voiceover' | 'full'

/** 图片脚本文案模板 */
export type AiScriptImageTemplate = 'prompt' | 'caption' | 'series'

/** 音频脚本文案模板 */
export type AiScriptAudioTemplate = 'podcast' | 'radio' | 'tts'

export interface AiScriptGenerateRequest {
  providerId: AiProviderId
  model: string
  topic: string
  template: AiScriptTemplate
  durationSec?: number
  style?: string
  extra?: string
}

export interface AiScriptGenerateResult {
  markdown: string
  outputPath?: string
  model: string
  providerId: AiProviderId
}

/** 文生图提示词中译英（本地 SD 等英文 CLIP 模型） */
export interface AiTranslatePromptRequest {
  text: string
  /** 缺省：选用已配置的首个 Chat 模型 */
  providerId?: AiProviderId
  model?: string
}

export interface AiTranslatePromptResult {
  text: string
  providerId: AiProviderId
  model: string
}

export interface AiImageGenerateRequest {
  providerId: AiProviderId
  model: string
  prompt: string
  negativePrompt?: string
  size?: string
  n?: number
  seed?: number
  /** @deprecated 请用 referenceImagePaths；单张兼容 */
  referenceImagePath?: string
  /** 参考图（Seedream / 万相等，按模型上限） */
  referenceImagePaths?: string[]
  /** DALL·E quality / 部分厂商画质档 */
  quality?: string
  /** DALL·E style 或万相风格枚举 */
  style?: string
  /** 万相垫图：repaint | refonly */
  refMode?: string
  /** 万相垫图强度 0–1 */
  refStrength?: number
  /** Seedream 5.5：opaque | transparent */
  background?: 'opaque' | 'transparent'
  outputDir?: string
}

export interface AiImageGenerateResult {
  outputPaths: string[]
  jobId: string
}

export interface AiAudioGenerateRequest {
  providerId: AiProviderId
  model: string
  text: string
  voice?: string
  speed?: number
  format?: 'mp3' | 'wav'
  outputDir?: string
  /** 音色试听：不写入任务历史 */
  preview?: boolean
}

export interface AiVoiceOption {
  id: string
  label: string
  providerId: AiProviderId
}

export interface AiAudioGenerateResult {
  outputPath: string
  jobId: string
}

export interface AiVideoGenerateRequest {
  providerId: AiProviderId
  model: string
  prompt: string
  /** 图生视频首帧（兼容历史；优先配合 inputMode） */
  imagePath?: string
  lastFramePath?: string
  referenceImagePaths?: string[]
  referenceVideoPath?: string
  referenceAudioPath?: string
  durationSec?: number
  aspectRatio?: string
  resolution?: string
  /** 可灵 std / pro */
  mode?: string
  inputMode?: AiVideoInputMode
  omniReferenceTaskType?: AiVideoOmniTaskType
  outputDir?: string
}

export interface AiVideoGenerateResult {
  outputPath: string
  jobId: string
}

export interface AiDewatermarkRegion {
  x: number
  y: number
  width: number
  height: number
}

export type AiDewatermarkMarkKind = 'rect' | 'pencil'

export interface AiDewatermarkPoint {
  x: number
  y: number
}

/** 去水印框选标记（源像素坐标，原点左上） */
export interface AiDewatermarkMark {
  id: string
  kind: AiDewatermarkMarkKind
  x: number
  y: number
  width: number
  height: number
  /** 绕中心顺时针旋转角度（度），默认 0 */
  rotation?: number
  /** 铅笔路径点 */
  points?: AiDewatermarkPoint[]
  /** 铅笔线宽（源像素），默认约 12 */
  strokeWidth?: number
}

/** 去水印质量档：快速 delogo / 精细 removelogo / 本地 LaMa */
export type DewatermarkQualityMode = 'fast' | 'quality' | 'ai'

export interface AiDewatermarkRequest {
  inputPath: string
  outputPath: string
  /** 多处标记（优先）；兼容旧版单 region */
  marks?: AiDewatermarkMark[]
  /** @deprecated 请用 marks；保留以兼容历史任务恢复 */
  region?: AiDewatermarkRegion
  /**
   * 质量模式。默认 fast。
   * preferAiInpaint=true 且未设 qualityMode 时视为 ai。
   */
  qualityMode?: DewatermarkQualityMode
  /** 视频抽帧间隔（秒）；仅 ai 模式「抽稀预览」时使用，正式导出默认逐帧 */
  sampleStepSec?: number
  /** @deprecated 请用 qualityMode:'ai'；保留兼容历史 */
  preferAiInpaint?: boolean
  /** 视频重编码是否优先 GPU；图片忽略 */
  useGpu?: boolean
  providerId?: AiProviderId
  model?: string
}

export interface LamaModelStatus {
  ready: boolean
  path: string
  sizeBytes: number
  /** 约 208MB（Carve lama_fp32.onnx） */
  expectedBytes: number
}

export interface AiDewatermarkResult {
  outputPath: string
  jobId: string
  method: 'delogo' | 'removelogo' | 'ai-inpaint'
  /** 实际使用的视频编码器标签；图片无 */
  encoder?: string
}

export interface AiJob {
  id: string
  tool: string
  label: string
  status: AiJobStatus
  percent: number
  message?: string
  outputPath?: string
  outputPaths?: string[]
  error?: string
  startedAt: number
  finishedAt?: number
  providerId?: AiProviderId
  /** 提交时的请求快照 */
  input?: Record<string, unknown>
  /** 完成后的结果快照 */
  output?: Record<string, unknown>
}

export interface AiPingResult {
  ok: boolean
  providerId: AiProviderId
  message: string
  latencyMs?: number
}

export type ResolutionPreset = '1080p' | '720p' | '480p' | 'custom'

/** 竖屏常用预设：宽×高；默认固定宽度时仅用宽度，高度按原比例计算 */
export const RESOLUTION_PRESETS: Record<
  Exclude<ResolutionPreset, 'custom'>,
  { width: number; height: number; label: string }
> = {
  '480p': { width: 480, height: 854, label: '480×854' },
  '720p': { width: 720, height: 1280, label: '720×1280' },
  '1080p': { width: 1080, height: 1920, label: '1080×1920' }
}

/** ---------- 图片模块 ---------- */

export interface ImageInfo {
  path: string
  width: number
  height: number
  format: string
  size: number
  hasOrientation: boolean
}

export type ImageFormat = 'jpg' | 'png' | 'webp' | 'bmp' | 'ico'

export interface ImageConvertOptions {
  inputPath: string
  outputPath: string
  format: ImageFormat
}

export interface ImageConvertResult {
  outputPath: string
  sizeAfter: number
}

export interface ImageCompressOptions {
  inputPath: string
  outputPath: string
  /** 目标最大体积（MB）；优先于 quality */
  maxSizeMB?: number
  /** 质量 1–100，默认 80；仅在未设 maxSizeMB 时生效 */
  quality?: number
}

export interface ImageCompressResult {
  outputPath: string
  sizeBefore: number
  sizeAfter: number
  compressed: boolean
  quality: number
}

export type ImageRotateAngle = 0 | 90 | 180 | 270

export interface ImageRotateOptions {
  inputPath: string
  outputPath: string
  angle: ImageRotateAngle
  flipHorizontal?: boolean
  flipVertical?: boolean
}

export interface ImageRotateResult {
  outputPath: string
  sizeAfter: number
  width: number
  height: number
}

/** maxEdge：限制最长边；fixedWidth：固定宽度等比；exact：指定宽高 */
export type ImageScaleMode = 'maxEdge' | 'fixedWidth' | 'exact'

export interface ImageResizeOptions {
  inputPath: string
  outputPath: string
  scaleMode: ImageScaleMode
  /** maxEdge 模式：最长边像素；fixedWidth：目标宽度；exact：宽度 */
  width: number
  /** exact 模式目标高度；其他模式可忽略 */
  height?: number
}

export interface ImageResizeResult {
  outputPath: string
  sizeAfter: number
  width: number
  height: number
}

export interface ImageWatermarkOptions {
  inputPath: string
  outputPath: string
  text: string
  position: WatermarkPosition
  /** 0–1 */
  opacity: number
  fontSize: number
  /** CSS 颜色，如 #FFFFFF */
  color: string
}

export interface ImageWatermarkResult {
  outputPath: string
  sizeAfter: number
}

/** ratio：按比例居中裁剪；custom：指定像素区域 */
export type ImageCropMode = 'ratio' | 'custom'

export type ImageCropRatio = '1:1' | '4:3' | '3:4' | '16:9' | '9:16' | '3:2' | '2:3'

export interface ImageCropOptions {
  inputPath: string
  outputPath: string
  mode: ImageCropMode
  /** ratio 模式 */
  ratio?: ImageCropRatio
  /** custom：左上角 x */
  left?: number
  /** custom：左上角 y */
  top?: number
  /** custom：宽度 */
  width?: number
  /** custom：高度 */
  height?: number
}

export interface ImageCropResult {
  outputPath: string
  sizeAfter: number
  width: number
  height: number
}

export interface ImageLogoWatermarkOptions {
  inputPath: string
  outputPath: string
  logoPath: string
  position: WatermarkPosition
  /** 0–1 */
  opacity: number
  /** Logo 宽度占底图宽度的百分比，默认 20 */
  scalePercent: number
  /** 边距像素，默认 16 */
  margin?: number
}

export interface ImageLogoWatermarkResult {
  outputPath: string
  sizeAfter: number
}

export interface ImageStripExifOptions {
  inputPath: string
  outputPath: string
}

export interface ImageStripExifResult {
  outputPath: string
  sizeBefore: number
  sizeAfter: number
}

export type ImageCollageLayout = 'horizontal' | 'vertical' | 'grid'

export interface ImageCollageOptions {
  inputPaths: string[]
  outputPath: string
  layout: ImageCollageLayout
  /** 间距像素，默认 8 */
  gap?: number
  /** 背景色，默认 #FFFFFF */
  background?: string
  /** grid 列数；默认自动（ceil(sqrt(n))） */
  columns?: number
  /** 单格最长边限制，默认 800；0 表示不缩放 */
  cellMaxEdge?: number
}

export interface ImageCollageResult {
  outputPath: string
  sizeAfter: number
  width: number
  height: number
}

/** ai：本地模型去背景；color：按角落取样去纯色背景 */
export type ImageCutoutMode = 'ai' | 'color'

export interface ImageCutoutOptions {
  inputPath: string
  outputPath: string
  mode: ImageCutoutMode
  /** color 模式容差 0–255，默认 32 */
  tolerance?: number
}

export interface ImageCutoutResult {
  outputPath: string
  sizeAfter: number
}

/** ---------- 音频模块（独立音频文件） ---------- */

export interface AudioInfo {
  path: string
  duration: number
  codec: string
  format: string
  size: number
  sampleRate: number
  channels: number
  bitrate: number
  hasCover: boolean
}

/** 独立音频工具输出格式（含 flac/ogg；视频提取仍用 AudioFormat） */
export type AudioFileFormat = 'mp3' | 'm4a' | 'wav' | 'flac' | 'ogg'

export interface AudioConvertOptions {
  inputPath: string
  outputPath: string
  format: AudioFileFormat
  /** 有损格式码率 kbps，默认 192；wav/flac 忽略 */
  bitrateKbps?: number
}

export interface AudioConvertResult {
  outputPath: string
  sizeAfter: number
}

export interface AudioCompressOptions {
  inputPath: string
  outputPath: string
  /** 目标码率 kbps，默认 128；输出按扩展名/原格式有损编码 */
  bitrateKbps?: number
  /** 强制输出格式；默认按输入扩展推断，无损则转 mp3 */
  format?: AudioFileFormat
}

export interface AudioCompressResult {
  outputPath: string
  sizeBefore: number
  sizeAfter: number
  bitrateKbps: number
}

export interface AudioTrimOptions {
  inputPath: string
  outputPath: string
  startSec: number
  endSec: number
  /** true 重编码精确裁切；false 尽量流复制 */
  precise?: boolean
  fadeInSec?: number
  fadeOutSec?: number
}

export interface AudioTrimResult {
  outputPath: string
  duration: number
  sizeAfter: number
}

export interface AudioMergeOptions {
  inputPaths: string[]
  outputPath: string
  format?: AudioFileFormat
  bitrateKbps?: number
}

export interface AudioMergeResult {
  outputPath: string
  sizeAfter: number
  duration: number
}

export type AudioVolumeMode = 'gain' | 'loudnorm'

export interface AudioVolumeOptions {
  inputPath: string
  outputPath: string
  mode: AudioVolumeMode
  /** gain 模式：增益 dB，可为负 */
  gainDb?: number
  /** loudnorm 目标响度 LUFS，默认 -16 */
  targetLufs?: number
}

export interface AudioVolumeResult {
  outputPath: string
  sizeAfter: number
}

export interface AudioSpeedOptions {
  inputPath: string
  outputPath: string
  /** 速度倍率，0.5–4；1 为原速 */
  speed: number
  /** 是否同时变调（简易算法或 rubberband）；false 时尽量保持音高 */
  changePitch?: boolean
  /** 半音变调，-12～12；仅 changePitch 时生效，与 speed 可叠加 */
  pitchSemitones?: number
}

export interface AudioSpeedResult {
  outputPath: string
  sizeAfter: number
  usedRubberband: boolean
}

export type AudioEqPreset = 'flat' | 'voice' | 'bass' | 'podcast' | 'custom'

export interface AudioEqOptions {
  inputPath: string
  outputPath: string
  preset: AudioEqPreset
  /** custom：低频增益 dB */
  bassDb?: number
  /** custom：中频增益 dB */
  midDb?: number
  /** custom：高频增益 dB */
  trebleDb?: number
}

export interface AudioEqResult {
  outputPath: string
  sizeAfter: number
}

export type AudioReplaceAlign = 'shortest' | 'loop' | 'pad'

export interface AudioReplaceTrackOptions {
  videoPath: string
  audioPath: string
  outputPath: string
  align: AudioReplaceAlign
}

export interface AudioReplaceTrackResult {
  outputPath: string
  sizeAfter: number
}

export interface AudioMixTrack {
  path: string
  /** 音量倍率，默认 1 */
  volume?: number
  /** 起始延迟秒，默认 0 */
  delaySec?: number
}

export interface AudioMixOptions {
  tracks: AudioMixTrack[]
  outputPath: string
  format?: AudioFileFormat
  bitrateKbps?: number
}

export interface AudioMixResult {
  outputPath: string
  sizeAfter: number
}

export type AudioDenoiseStrength = 'low' | 'medium' | 'high'

export interface AudioDenoiseOptions {
  inputPath: string
  outputPath: string
  strength: AudioDenoiseStrength
}

export interface AudioDenoiseResult {
  outputPath: string
  sizeAfter: number
}

export type AudioCoverMode = 'embed' | 'export' | 'clear'

export interface AudioCoverOptions {
  inputPath: string
  outputPath: string
  mode: AudioCoverMode
  /** embed 时封面图路径；export 时可忽略（输出为图片） */
  coverImagePath?: string
}

export interface AudioCoverResult {
  outputPath: string
  sizeAfter: number
}

export interface AudioRecordSaveOptions {
  /** 渲染进程录制的临时 webm/ogg 等 */
  tempInputPath: string
  outputPath: string
  format: AudioFileFormat
  bitrateKbps?: number
}

export interface AudioRecordSaveResult {
  outputPath: string
  sizeAfter: number
}
