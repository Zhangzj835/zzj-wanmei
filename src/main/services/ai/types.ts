import type {
  AiAudioGenerateRequest,
  AiCapability,
  AiChatRequest,
  AiChatResult,
  AiImageGenerateRequest,
  AiImageModelParams,
  AiJobStatus,
  AiProviderId,
  AiVideoGenerateRequest,
  AiVideoModelParams
} from '../../../shared/types'

export interface AiRequestContext {
  apiKey: string
  baseUrl: string
  /** 自建代理时附带 */
  accessToken?: string | null
  signal?: AbortSignal
}

export interface AiJobHandle {
  remoteJobId: string
  providerId: AiProviderId
  status: AiJobStatus
  resultUrl?: string
  resultUrls?: string[]
  resultBase64?: string[]
  error?: string
  percent?: number
  message?: string
}

export interface AiBinaryResult {
  bytes: Buffer
  mime: string
  ext: string
}

export interface AiCatalogModel {
  id: string
  /** 下拉显示名；缺省用 id */
  label?: string
  /** 模型简介 */
  description?: string
  /** 能力要点 */
  features?: string[]
  /** video / image：分型号参数声明 */
  params?: AiVideoModelParams | AiImageModelParams
}

export interface AiProvider {
  id: AiProviderId
  label: string
  capabilities: AiCapability[]
  defaultModels: Partial<Record<AiCapability, string>>
  /** 可选：某能力下的多模型清单；缺省则仅暴露 defaultModels */
  modelCatalog?: Partial<Record<AiCapability, AiCatalogModel[]>>
  /** 直连厂商时的默认 API base（不含路径） */
  defaultBaseUrl: string
  ping?(ctx: AiRequestContext): Promise<void>
  chat?(req: AiChatRequest, ctx: AiRequestContext): Promise<AiChatResult>
  generateImage?(
    req: AiImageGenerateRequest,
    ctx: AiRequestContext
  ): Promise<AiJobHandle | { images: AiBinaryResult[] }>
  pollImage?(remoteJobId: string, ctx: AiRequestContext): Promise<AiJobHandle>
  generateAudio?(
    req: AiAudioGenerateRequest,
    ctx: AiRequestContext
  ): Promise<AiJobHandle | AiBinaryResult>
  pollAudio?(remoteJobId: string, ctx: AiRequestContext): Promise<AiJobHandle>
  generateVideo?(
    req: AiVideoGenerateRequest,
    ctx: AiRequestContext
  ): Promise<AiJobHandle>
  pollVideo?(remoteJobId: string, ctx: AiRequestContext): Promise<AiJobHandle>
  inpaint?(
    inputBytes: Buffer,
    maskBytes: Buffer,
    prompt: string,
    ctx: AiRequestContext,
    model?: string
  ): Promise<AiBinaryResult>
}

export class AiError extends Error {
  readonly code: string
  readonly status?: number

  constructor(message: string, code = 'AI_ERROR', status?: number) {
    super(message)
    this.name = 'AiError'
    this.code = code
    this.status = status
  }
}
