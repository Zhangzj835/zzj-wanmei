export interface VideoInfo {
  path: string
  width: number
  height: number
  duration: number
  codec: string
  format: string
  size: number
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

export interface CloneOptions {
  inputPath: string
  outputPath: string
}

export interface CloneResult {
  outputPath: string
  md5Before: string
  md5After: string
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
