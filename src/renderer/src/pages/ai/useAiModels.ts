import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AiCapability, AiModelOption, AiProviderStatus } from '../../../../shared/types'

export function useAiModels(capability: AiCapability): {
  providers: AiProviderStatus[]
  models: AiModelOption[]
  availableModels: AiModelOption[]
  selectedModelId: string
  setSelectedModelId: (id: string) => void
  selectedOption: AiModelOption | undefined
  providerId: AiModelOption['providerId'] | null
  model: string
  loading: boolean
  hasAnyKey: boolean
  reload: () => Promise<void>
} {
  const [providers, setProviders] = useState<AiProviderStatus[]>([])
  const [models, setModels] = useState<AiModelOption[]>([])
  const [selectedModelId, setSelectedModelId] = useState('')
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [p, m, settings] = await Promise.all([
        window.wanmeiAPI.aiListProviders(),
        window.wanmeiAPI.aiListModels(capability),
        window.wanmeiAPI.getUserSettings()
      ])
      setProviders(p)
      setModels(m)
      const configured = new Set(p.filter((x) => x.configured).map((x) => x.id))
      const available = m.filter((x) => configured.has(x.providerId))
      const preferred = settings.aiDefaultModels?.[capability]
      const initial =
        (preferred && available.find((x) => x.id === preferred)?.id) ||
        available[0]?.id ||
        m[0]?.id ||
        ''
      setSelectedModelId((prev) => (prev && available.some((x) => x.id === prev) ? prev : initial))
    } finally {
      setLoading(false)
    }
  }, [capability])

  useEffect(() => {
    void reload()
  }, [reload])

  const keyedModels = useMemo(() => {
    const configured = new Set(providers.filter((p) => p.configured).map((p) => p.id))
    return models.filter((m) => configured.has(m.providerId))
  }, [models, providers])

  const availableModels = useMemo(() => {
    // 当前能力下有已配置厂商时只列它们；否则列出全部便于浏览（发送仍由 hasAnyKey 门禁）
    return keyedModels.length ? keyedModels : models
  }, [keyedModels, models])

  const selected = availableModels.find((m) => m.id === selectedModelId) || availableModels[0]
  // 仅当「本 capability」存在可用厂商模型时才算可发送（避免 local 误开脚本/视频页）
  const hasAnyKey = keyedModels.length > 0

  return {
    providers,
    models,
    availableModels,
    selectedModelId: selected?.id || '',
    setSelectedModelId,
    selectedOption: selected,
    providerId: selected?.providerId ?? null,
    model: selected?.id?.split(':').slice(1).join(':') || '',
    loading,
    hasAnyKey,
    reload
  }
}
