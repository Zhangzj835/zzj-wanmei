import type { AiCapability, AiProviderId } from '../../../shared/types'
import { listModelsForCapabilitySync } from '../ai/providers'
import { listProviderStatuses } from '../ai/ai-router'

/**
 * 解析节点配置的 provider/model；缺省时取已配置厂商的第一个可用模型。
 */
export function resolveProviderModel(
  capability: AiCapability,
  providerId?: AiProviderId,
  model?: string
): { providerId: AiProviderId; model: string } {
  const models = listModelsForCapabilitySync(capability)
  const statuses = listProviderStatuses()
  const configured = new Set(statuses.filter((s) => s.configured).map((s) => s.id))

  if (providerId && model) {
    return { providerId, model }
  }

  if (providerId) {
    const match = models.find((m) => m.providerId === providerId)
    if (match) {
      // model id in catalog is "provider:realId" for some; AiModelOption.id includes provider prefix
      const real = match.id.includes(':') ? match.id.slice(match.id.indexOf(':') + 1) : match.id
      return { providerId, model: model || real }
    }
    const p = statuses.find((s) => s.id === providerId)
    if (p?.configured) {
      throw new Error(`厂商 ${providerId} 已配置但无 ${capability} 模型，请在节点中指定 model`)
    }
  }

  const preferred = models.find((m) => configured.has(m.providerId)) || models[0]
  if (!preferred) {
    throw new Error(`没有可用的 ${capability} 模型，请先在设置中配置 API Key 或登录账号代理`)
  }
  const real = preferred.id.includes(':')
    ? preferred.id.slice(preferred.id.indexOf(':') + 1)
    : preferred.id
  return { providerId: preferred.providerId, model: model || real }
}
