import {
  creditsPricing,
  lookupVendorPricing
} from '../../../../shared/ai-model-pricing'
import type {
  AiCapability,
  AiImageModelParams,
  AiModelOption,
  AiProviderId
} from '../../../../shared/types'
import type { AiCatalogModel, AiProvider } from '../types'
import { createOpenAiCompatibleProvider } from './openai-compatible'
import { dashscopeProvider } from './dashscope'
import { klingProvider } from './kling'
import { volcengineProvider } from './volcengine'
import { localProvider } from './local'

const OPENAI_DALLE3_PARAMS: AiImageModelParams = {
  sizes: [
    { id: '1024x1024', label: '1024×1024（1:1）' },
    { id: '1792x1024', label: '1792×1024（横图）' },
    { id: '1024x1792', label: '1024×1792（竖图）' }
  ],
  defaultSize: '1024x1024',
  n: { min: 1, max: 1, default: 1 },
  negativePrompt: false,
  seed: false,
  maxReferenceImages: 0,
  qualities: [
    { id: 'standard', label: '标准（standard）' },
    { id: 'hd', label: '高清（hd）' }
  ],
  styles: [
    { id: 'vivid', label: '鲜艳（vivid）' },
    { id: 'natural', label: '自然（natural）' }
  ],
  sizeField: 'size'
}

const OPENAI_IMAGE_CATALOG: AiCatalogModel[] = [
  {
    id: 'dall-e-3',
    label: 'DALL·E 3',
    description:
      'OpenAI DALL·E 3：提示词理解强，支持横竖构图与 HD 画质。每次仅生成 1 张，不支持参考图与负面提示词。',
    features: [
      '尺寸：1024×1024 / 1792×1024 / 1024×1792',
      '画质：standard / hd',
      '风格：vivid / natural',
      '单次 1 张（n=1）',
      '不支持参考图、负面提示词'
    ],
    params: OPENAI_DALLE3_PARAMS
  }
]

const SILICONFLOW_FLUX_PARAMS: AiImageModelParams = {
  sizes: [
    { id: '1024x1024', label: '1024×1024' },
    { id: '1024x576', label: '1024×576（16:9）' },
    { id: '576x1024', label: '576×1024（9:16）' },
    { id: '768x1024', label: '768×1024' },
    { id: '512x1024', label: '512×1024' },
    { id: '768x512', label: '768×512' }
  ],
  defaultSize: '1024x1024',
  n: { min: 1, max: 4, default: 1 },
  negativePrompt: true,
  seed: true,
  maxReferenceImages: 0,
  sizeField: 'image_size'
}

const SILICONFLOW_IMAGE_CATALOG: AiCatalogModel[] = [
  {
    id: 'black-forest-labs/FLUX.1-schnell',
    label: 'FLUX.1 Schnell',
    description:
      'SiliconFlow 托管的 FLUX.1 Schnell：速度快、成本低，适合草稿与批量出图。使用 image_size 指定分辨率。',
    features: [
      '多档 image_size（含 16:9 / 9:16）',
      '一次最多 4 张',
      '负面提示词、随机种子',
      '不支持参考图（文生图）'
    ],
    params: SILICONFLOW_FLUX_PARAMS
  }
]

const openai = createOpenAiCompatibleProvider({
  id: 'openai',
  label: 'OpenAI',
  defaultBaseUrl: 'https://api.openai.com/v1',
  chatModel: 'gpt-4o-mini',
  imageModel: 'dall-e-3',
  ttsModel: 'tts-1',
  capabilities: ['chat', 'image', 'audio'],
  imageCatalog: OPENAI_IMAGE_CATALOG
})

const deepseek = createOpenAiCompatibleProvider({
  id: 'deepseek',
  label: 'DeepSeek',
  defaultBaseUrl: 'https://api.deepseek.com/v1',
  chatModel: 'deepseek-chat',
  capabilities: ['chat']
})

const siliconflow = createOpenAiCompatibleProvider({
  id: 'siliconflow',
  label: 'SiliconFlow',
  defaultBaseUrl: 'https://api.siliconflow.cn/v1',
  chatModel: 'deepseek-ai/DeepSeek-V3',
  imageModel: 'black-forest-labs/FLUX.1-schnell',
  ttsModel: 'FunAudioLLM/CosyVoice2-0.5B',
  capabilities: ['chat', 'image', 'audio'],
  imageCatalog: SILICONFLOW_IMAGE_CATALOG
})

/** 自建万媒后端：OpenAI 兼容 + 扩展视频/任务 */
const wanmei = createOpenAiCompatibleProvider({
  id: 'wanmei',
  label: '万媒账号代理',
  defaultBaseUrl: '',
  chatModel: 'default',
  imageModel: 'default',
  ttsModel: 'default',
  capabilities: ['chat', 'image', 'audio', 'video', 'inpaint']
})

const registry: Record<AiProviderId, AiProvider> = {
  openai,
  deepseek,
  dashscope: dashscopeProvider,
  siliconflow,
  kling: klingProvider,
  volcengine: volcengineProvider,
  wanmei,
  local: localProvider
}

export function getProvider(id: AiProviderId): AiProvider {
  const p = registry[id]
  if (!p) throw new Error(`未知 AI 厂商：${id}`)
  return p
}

export function listProviders(): AiProvider[] {
  return Object.values(registry)
}

export function listModelsForCapabilitySync(capability: AiCapability): AiModelOption[] {
  const out: AiModelOption[] = []
  for (const p of listProviders()) {
    if (p.id === 'wanmei') continue
    if (!p.capabilities.includes(capability)) continue
    const catalog = p.modelCatalog?.[capability]
    if (catalog?.length) {
      for (const m of catalog) {
        out.push({
          id: `${p.id}:${m.id}`,
          label: m.label ? `${p.label} · ${m.label}` : `${p.label} · ${m.id}`,
          providerId: p.id,
          capability,
          pricing: lookupVendorPricing(p.id, m.id, capability),
          ...(m.params ? { params: m.params } : {}),
          ...(m.description ? { description: m.description } : {}),
          ...(m.features?.length ? { features: m.features } : {})
        })
      }
      continue
    }
    const model = p.defaultModels[capability]
    if (!model) continue
    out.push({
      id: `${p.id}:${model}`,
      label: `${p.label} · ${model}`,
      providerId: p.id,
      capability,
      pricing: lookupVendorPricing(p.id, model, capability)
    })
  }
  return out
}

function localModelsForCapability(capability: AiCapability): AiModelOption[] {
  return listModelsForCapabilitySync(capability).filter((m) => m.providerId === 'local')
}

/** 账号代理模式下从后端拉取模型；否则返回本地厂商 catalog。本地 ONNX 始终并列可选。 */
export async function listModelsForCapability(capability: AiCapability): Promise<AiModelOption[]> {
  const { resolveCredentialMode } = await import('../ai-router')
  const { getConfig, getSession } = await import('../../auth')
  const { fetchJson } = await import('../http')
  const session = getSession()
  const localExtra = localModelsForCapability(capability)
  if (resolveCredentialMode(session) === 'preferAccount') {
    const apiBaseUrl = getConfig().apiBaseUrl?.trim()
    if (apiBaseUrl && session.accessToken) {
      try {
        const base = /\/v1$/i.test(apiBaseUrl.replace(/\/+$/, ''))
          ? apiBaseUrl.replace(/\/+$/, '')
          : `${apiBaseUrl.replace(/\/+$/, '')}/v1`
        const data = await fetchJson<{
          data?: Array<{
            id: string
            label?: string
            capability?: string
            unitPrice?: number
            unitType?: string
          }>
        }>(`${base}/models`, {
          headers: { Authorization: `Bearer ${session.accessToken}`, Accept: 'application/json' }
        })
        const rows = (data.data || []).filter(
          (m) => !m.capability || m.capability === capability
        )
        if (rows.length) {
          return [
            ...rows.map((m) => ({
              id: `wanmei:${m.id}`,
              label: m.label ? `万媒账号 · ${m.label}` : `万媒账号 · ${m.id}`,
              providerId: 'wanmei' as AiProviderId,
              capability,
              pricing:
                m.unitPrice != null && m.unitType
                  ? creditsPricing(m.unitPrice, m.unitType)
                  : creditsPricing(1, 'per_request')
            })),
            ...localExtra
          ]
        }
      } catch {
        /* fall through */
      }
    }
    return [
      {
        id: `wanmei:default`,
        label: '万媒账号 · default',
        providerId: 'wanmei',
        capability
      },
      ...localExtra
    ]
  }
  return listModelsForCapabilitySync(capability)
}

export { registry as providerRegistry }
