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

  const availableModels = useMemo(() => {
    const configured = new Set(providers.filter((p) => p.configured).map((p) => p.id))
    const filtered = models.filter((m) => configured.has(m.providerId))
    return filtered.length ? filtered : models
  }, [models, providers])

  const selected = availableModels.find((m) => m.id === selectedModelId) || availableModels[0]
  const hasAnyKey =
    providers.some((p) => p.configured) || availableModels.some((m) => m.providerId === 'wanmei')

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
