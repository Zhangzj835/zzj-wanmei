export interface VideoInfo {
  path: string
  width: number
  height: number
  duration: number
  codec: string
  format: string
  size: number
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
}

export interface AppConfig {
  apiBaseUrl: string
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
