import type {
  AiCapability,
  AiCredentialMode,
  AiProviderId,
  AiProviderStatus,
  AuthSession
} from '../../../shared/types'
import { getConfig, getSession } from '../auth'
import { getUserSettings } from '../user-settings'
import {
  getProviderApiKey,
  getProviderKeyHint,
  hasProviderApiKey
} from './credential-store'
import { getProvider, listProviders } from './providers'
import type { AiProvider, AiRequestContext } from './types'
import { AiError } from './types'

export interface ResolvedRoute {
  provider: AiProvider
  ctx: AiRequestContext
  via: 'userKey' | 'account'
}

export function listProviderStatuses(): AiProviderStatus[] {
  const session = getSession()
  const accountMode = resolveCredentialMode(session) === 'preferAccount'
  const list: AiProviderStatus[] = listProviders()
    .filter((p) => p.id !== 'wanmei')
    .map((p) => {
      if (p.id === 'local') {
        return {
          id: p.id,
          label: p.label,
          capabilities: p.capabilities,
          configured: true,
          keyHint: '本地 ONNX'
        }
      }
      return {
        id: p.id,
        label: p.label,
        capabilities: p.capabilities,
        configured: hasProviderApiKey(p.id),
        keyHint: getProviderKeyHint(p.id)
      }
    })
  if (accountMode) {
    list.unshift({
      id: 'wanmei',
      label: '万媒账号代理',
      capabilities: getProvider('wanmei').capabilities,
      configured: true,
      keyHint: '账号代理'
    })
  }
  return list
}

export function resolveCredentialMode(
  session: AuthSession = getSession(),
  mode?: AiCredentialMode
): AiCredentialMode {
  const settingsMode = mode ?? getUserSettings().aiCredentialMode
  const apiBaseUrl = getConfig().apiBaseUrl?.trim()
  if (session.mode !== 'online' || !session.authenticated || !apiBaseUrl) {
    return 'preferUserKey'
  }
  return settingsMode
}

export function resolveRoute(
  providerId: AiProviderId,
  capability: AiCapability,
  signal?: AbortSignal
): ResolvedRoute {
  // 本地 ONNX：始终直连，不受账号代理模式影响
  if (providerId === 'local') {
    const provider = getProvider('local')
    if (!provider.capabilities.includes(capability)) {
      throw new AiError(`${provider.label} 不支持 ${capability}`, 'UNSUPPORTED')
    }
    return {
      provider,
      via: 'userKey',
      ctx: { apiKey: 'local', baseUrl: 'local://onnx', accessToken: null, signal }
    }
  }

  const session = getSession()
  const mode = resolveCredentialMode(session)
  const apiBaseUrl = getConfig().apiBaseUrl?.trim()

  if (mode === 'preferAccount' && session.mode === 'online' && apiBaseUrl) {
    const provider = getProvider('wanmei')
    if (!provider.capabilities.includes(capability)) {
      throw new AiError(`账号代理暂不支持能力：${capability}`, 'UNSUPPORTED')
    }
    return {
      provider,
      via: 'account',
      ctx: {
        apiKey: 'account',
        baseUrl: joinV1(apiBaseUrl),
        accessToken: session.accessToken,
        signal
      }
    }
  }

  const provider = getProvider(providerId)
  if (!provider.capabilities.includes(capability)) {
    throw new AiError(`${provider.label} 不支持 ${capability}`, 'UNSUPPORTED')
  }

  const apiKey = getProviderApiKey(providerId)
  if (!apiKey) {
    throw new AiError(`请先在设置中配置 ${provider.label} 的 API Key`, 'NO_API_KEY')
  }
  const baseUrl = provider.defaultBaseUrl
  if (!baseUrl) {
    throw new AiError(`${provider.label} 缺少 API 地址`, 'NO_BASE_URL')
  }
  return {
    provider,
    via: 'userKey',
    ctx: { apiKey, baseUrl, accessToken: null, signal }
  }
}

function joinV1(apiBaseUrl: string): string {
  const trimmed = apiBaseUrl.replace(/\/+$/, '')
  if (/\/v1$/i.test(trimmed)) return trimmed
  return `${trimmed}/v1`
}

export async function pingProvider(providerId: AiProviderId): Promise<{
  ok: boolean
  message: string
  latencyMs: number
  providerId: AiProviderId
}> {
  const started = Date.now()
  try {
    const capability = pickPingCapability(providerId)
    const route = resolveRoute(providerId, capability)
    if (!route.provider.ping) {
      return {
        ok: true,
        message: '已配置 Key（该厂商无连通探测接口）',
        latencyMs: Date.now() - started,
        providerId
      }
    }
    await route.provider.ping(route.ctx)
    return {
      ok: true,
      message: `连通成功（${route.via === 'account' ? '账号代理' : '自备 Key'}）`,
      latencyMs: Date.now() - started,
      providerId
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - started,
      providerId
    }
  }
}

function pickPingCapability(providerId: AiProviderId): AiCapability {
  const p = getProvider(providerId)
  const order: AiCapability[] = ['chat', 'image', 'audio', 'video', 'inpaint']
  for (const c of order) {
    if (p.capabilities.includes(c)) return c
  }
  return 'chat'
}
