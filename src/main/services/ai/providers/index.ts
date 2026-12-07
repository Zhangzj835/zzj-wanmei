import type { AiCapability, AiModelOption, AiProviderId } from '../../../../shared/types'
import type { AiProvider } from '../types'
import { createOpenAiCompatibleProvider } from './openai-compatible'
import { dashscopeProvider } from './dashscope'
import { klingProvider } from './kling'
import { volcengineProvider } from './volcengine'

const openai = createOpenAiCompatibleProvider({
  id: 'openai',
  label: 'OpenAI',
  defaultBaseUrl: 'https://api.openai.com/v1',
  chatModel: 'gpt-4o-mini',
  imageModel: 'dall-e-3',
  ttsModel: 'tts-1',
  capabilities: ['chat', 'image', 'audio']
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
  capabilities: ['chat', 'image', 'audio']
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
  wanmei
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
          ...(m.params ? { params: m.params } : {})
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
      capability
    })
  }
  return out
}

/** 账号代理模式下从后端拉取模型；否则返回本地厂商 catalog */
export async function listModelsForCapability(capability: AiCapability): Promise<AiModelOption[]> {
  const { resolveCredentialMode } = await import('../ai-router')
  const { getConfig, getSession } = await import('../../auth')
  const { fetchJson } = await import('../http')
  const session = getSession()
  if (resolveCredentialMode(session) === 'preferAccount') {
    const apiBaseUrl = getConfig().apiBaseUrl?.trim()
    if (apiBaseUrl && session.accessToken) {
      try {
        const base = /\/v1$/i.test(apiBaseUrl.replace(/\/+$/, ''))
          ? apiBaseUrl.replace(/\/+$/, '')
          : `${apiBaseUrl.replace(/\/+$/, '')}/v1`
        const data = await fetchJson<{
          data?: Array<{ id: string; label?: string; capability?: string }>
        }>(`${base}/models`, {
          headers: { Authorization: `Bearer ${session.accessToken}`, Accept: 'application/json' }
        })
        const rows = (data.data || []).filter(
          (m) => !m.capability || m.capability === capability
        )
        if (rows.length) {
          return rows.map((m) => ({
            id: `wanmei:${m.id}`,
            label: m.label ? `万媒账号 · ${m.label}` : `万媒账号 · ${m.id}`,
            providerId: 'wanmei' as AiProviderId,
            capability
          }))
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
      }
    ]
  }
  return listModelsForCapabilitySync(capability)
}

export { registry as providerRegistry }
