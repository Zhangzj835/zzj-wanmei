import type {
  AiCapability,
  AiModelPricing,
  AiPriceUnitType,
  AiProviderId
} from './types'

export interface AiCostUsage {
  /** chat：预估总 token（含输出） */
  tokens?: number
  /** image：张数 */
  images?: number
  /** video：秒数（-1 / 智能时长时用 defaultSeconds） */
  seconds?: number
  defaultSeconds?: number
  /** audio / 按次 */
  requests?: number
  /** audio TTS：字符数 */
  chars?: number
  mode?: string
  resolution?: string
  quality?: string
}

function p(
  unitPrice: number,
  unitType: AiPriceUnitType,
  extra?: Partial<AiModelPricing>
): AiModelPricing {
  return { unitPrice, unitType, currency: 'CNY', ...extra }
}

/**
 * 自备 API Key 时的公开价参考（人民币，约数；以厂商账单为准）。
 * key = `${providerId}:${rawModelId}`
 */
const VENDOR_PRICING: Record<string, AiModelPricing> = {
  // —— Chat ——
  'openai:gpt-4o-mini': p(0.0015, 'per_1k_tokens', { note: '约按输入+输出均值估算' }),
  'openai:gpt-4o': p(0.03, 'per_1k_tokens'),
  'deepseek:deepseek-chat': p(0.002, 'per_1k_tokens'),
  'deepseek:deepseek-reasoner': p(0.004, 'per_1k_tokens'),
  'siliconflow:deepseek-ai/DeepSeek-V3': p(0.008, 'per_1k_tokens'),
  'volcengine:doubao-seed-1-6-251015': p(0.004, 'per_1k_tokens'),
  'volcengine:doubao-seed-1-6-lite-251015': p(0.0015, 'per_1k_tokens'),
  'volcengine:doubao-1-5-pro-32k-250115': p(0.005, 'per_1k_tokens'),
  'volcengine:doubao-seed-2-1-pro-260915': p(0.008, 'per_1k_tokens'),
  'dashscope:qwen-plus': p(0.004, 'per_1k_tokens'),
  'dashscope:qwen-turbo': p(0.001, 'per_1k_tokens'),
  'dashscope:qwen-max': p(0.02, 'per_1k_tokens'),

  // —— Image ——
  'openai:dall-e-3': p(0.28, 'per_image', {
    qualityMultiplier: { standard: 1, hd: 1.8 },
    note: 'standard≈$0.04 / hd 更高；按汇率约算'
  }),
  'siliconflow:black-forest-labs/FLUX.1-schnell': p(0.02, 'per_image'),
  'dashscope:wanx-v1': p(0.16, 'per_image'),
  'volcengine:doubao-seedream-5-5-261028': p(0.25, 'per_image', {
    note: '按分辨率档位约算，实际以方舟账单为准'
  }),
  'volcengine:doubao-seedream-4-0-260415': p(0.2, 'per_image'),
  'local:sd-turbo': p(0, 'per_image', { note: '本地 ONNX，无云端费用' }),
  'local:sd-1.5-fp16': p(0, 'per_image', { note: '本地 ONNX，无云端费用' }),
  'local:realistic-vision-v6': p(0, 'per_image', {
    note: '本地 ONNX Realistic Vision，无云端费用'
  }),
  'local:epicrealism': p(0, 'per_image', {
    note: '本地 ONNX epiCRealism，无云端费用'
  }),

  // —— Audio ——
  'openai:tts-1': p(0.11, 'per_1k_chars'),
  'openai:tts-1-hd': p(0.22, 'per_1k_chars'),
  'siliconflow:FunAudioLLM/CosyVoice2-0.5B': p(0.02, 'per_1k_chars'),
  'dashscope:qwen3-tts-flash': p(0.02, 'per_1k_chars'),
  'dashscope:cosyvoice-v1': p(0.02, 'per_1k_chars'),

  // —— Video: Kling（元/秒，std≈720p；pro / 更高分辨率用倍率）——
  'kling:kling-v1-6': p(0.32, 'per_second_video', {
    modeMultiplier: { std: 1, pro: 1.75 },
    note: '可灵公开价约数'
  }),
  'kling:kling-v2-1': p(0.32, 'per_second_video', {
    modeMultiplier: { std: 1, pro: 1.75 }
  }),
  'kling:kling-v2-1-master': p(1.6, 'per_second_video'),
  'kling:kling-v2-5-turbo': p(0.24, 'per_second_video', {
    modeMultiplier: { std: 1, pro: 1.67 }
  }),
  'kling:kling-v2-6': p(0.3, 'per_second_video', {
    modeMultiplier: { std: 1, pro: 1.67 },
    resolutionMultiplier: { '720p': 1, '1080p': 1.67, '720P': 1, '1080P': 1.67 }
  }),
  'kling:kling-v3': p(0.6, 'per_second_video', {
    resolutionMultiplier: {
      '720p': 1,
      '1080p': 1.33,
      '4k': 5,
      '720P': 1,
      '1080P': 1.33,
      '4K': 5
    }
  }),
  'kling:kling-v3-turbo': p(0.8, 'per_second_video', {
    resolutionMultiplier: { '720p': 1, '1080p': 1.25, '720P': 1, '1080P': 1.25 }
  }),
  'kling:kling-v4': p(1.0, 'per_second_video', {
    resolutionMultiplier: {
      '720p': 1,
      '1080p': 1.5,
      '4k': 3.5,
      '720P': 1,
      '1080P': 1.5,
      '4K': 3.5
    }
  }),
  'kling:kling-v4-flash': p(0.6, 'per_second_video'),

  // —— Video: 通义万相（约元/秒）——
  'dashscope:wanx2.1-t2v-plus': p(0.7, 'per_second_video'),
  'dashscope:wanx2.1-t2v-turbo': p(0.24, 'per_second_video'),
  'dashscope:wan2.2-t2v-plus': p(0.7, 'per_second_video'),
  'dashscope:wan2.5-t2v-preview': p(0.6, 'per_second_video'),
  'dashscope:wan2.6-t2v': p(0.6, 'per_second_video'),
  'dashscope:wanx2.1-i2v-plus': p(0.7, 'per_second_video'),
  'dashscope:wanx2.1-i2v-turbo': p(0.24, 'per_second_video'),
  'dashscope:wan2.5-i2v-preview': p(0.6, 'per_second_video'),
  'dashscope:wan2.6-i2v': p(0.6, 'per_second_video'),

  // —— Video: 火山 Seedance（约元/秒，分辨率倍率）——
  'volcengine:doubao-seedance-2-5-260628': p(0.8, 'per_second_video', {
    resolutionMultiplier: { '480p': 0.5, '720p': 1, '1080p': 1.8, '4k': 3.5 }
  }),
  'volcengine:doubao-seedance-2-5-flash-261115': p(0.35, 'per_second_video'),
  'volcengine:doubao-seedance-2-0-260128': p(0.6, 'per_second_video', {
    resolutionMultiplier: { '480p': 0.5, '720p': 1, '1080p': 1.8, '4k': 3.5 }
  }),
  'volcengine:doubao-seedance-2-0-fast-260128': p(0.35, 'per_second_video'),
  'volcengine:doubao-seedance-2-0-mini-260615': p(0.25, 'per_second_video'),
  'volcengine:doubao-seedance-1-5-pro-251215': p(0.5, 'per_second_video')
}

const CAPABILITY_FALLBACK: Record<AiCapability, AiModelPricing> = {
  chat: p(0.004, 'per_1k_tokens', { note: '未收录型号，按通用 Chat 均价估算' }),
  image: p(0.2, 'per_image', { note: '未收录型号，按通用出图均价估算' }),
  audio: p(0.03, 'per_1k_chars', { note: '未收录型号，按通用 TTS 均价估算' }),
  video: p(0.5, 'per_second_video', { note: '未收录型号，按通用视频均价估算' }),
  inpaint: p(0.2, 'per_image')
}

/** 账号代理积分：与 server seed / billing 对齐 */
export function creditsPricing(unitPrice: number, unitType: string): AiModelPricing {
  const mapped: AiPriceUnitType =
    unitType === 'per_1k_tokens' ||
    unitType === 'per_image' ||
    unitType === 'per_request' ||
    unitType === 'per_second_video' ||
    unitType === 'per_1k_chars'
      ? unitType
      : 'per_request'
  return {
    unitPrice,
    unitType: mapped,
    currency: 'credits',
    note: '万媒账号积分（预估）'
  }
}

export function lookupVendorPricing(
  providerId: AiProviderId,
  rawModelId: string,
  capability: AiCapability
): AiModelPricing {
  const key = `${providerId}:${rawModelId}`
  return VENDOR_PRICING[key] || CAPABILITY_FALLBACK[capability] || CAPABILITY_FALLBACK.chat
}

export function estimateTokensFromText(text: string, assumedCompletion = 800): number {
  const prompt = Math.max(1, Math.ceil(text.trim().length * 1.2))
  return prompt + assumedCompletion
}

export function estimateAiCost(pricing: AiModelPricing | undefined, usage: AiCostUsage): number | null {
  if (!pricing) return null
  let unit = pricing.unitPrice
  if (usage.mode && pricing.modeMultiplier?.[usage.mode] != null) {
    unit *= pricing.modeMultiplier[usage.mode]!
  }
  if (usage.resolution && pricing.resolutionMultiplier?.[usage.resolution] != null) {
    unit *= pricing.resolutionMultiplier[usage.resolution]!
  }
  if (usage.quality && pricing.qualityMultiplier?.[usage.quality] != null) {
    unit *= pricing.qualityMultiplier[usage.quality]!
  }

  switch (pricing.unitType) {
    case 'per_1k_tokens': {
      const tokens = usage.tokens ?? 1500
      return Math.max(0, (tokens / 1000) * unit)
    }
    case 'per_image': {
      const n = Math.max(1, usage.images ?? 1)
      return n * unit
    }
    case 'per_request': {
      const n = Math.max(1, usage.requests ?? 1)
      return n * unit
    }
    case 'per_second_video': {
      let sec = usage.seconds ?? usage.defaultSeconds ?? 5
      if (sec < 0) sec = usage.defaultSeconds ?? 5
      return Math.max(0, sec * unit)
    }
    case 'per_1k_chars': {
      const chars = Math.max(1, usage.chars ?? 0)
      return (chars / 1000) * unit
    }
    default:
      return unit
  }
}

export function formatAiCostEstimate(
  amount: number | null,
  pricing: AiModelPricing | undefined
): string | null {
  if (amount == null || !pricing || !Number.isFinite(amount)) return null
  if (pricing.currency === 'credits') {
    const credits = Math.max(1, Math.ceil(amount))
    return `预估 ${credits} 积分`
  }
  if (amount < 0.01) return '预估 <¥0.01'
  if (amount < 1) return `预估 ¥${amount.toFixed(2)}`
  if (amount < 100) return `预估 ¥${amount.toFixed(2)}`
  return `预估 ¥${amount.toFixed(1)}`
}
