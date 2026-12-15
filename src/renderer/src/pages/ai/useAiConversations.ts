import { useCallback, useEffect, useState } from 'react'
import type {
  AiConversation,
  AiConversationModule,
  AiConversationSummary
} from '../../../../shared/types'

const ACTIVE_KEY = (module: AiConversationModule): string => `wanmei-ai-conv-active-${module}`

export function useAiConversations(module: AiConversationModule): {
  summaries: AiConversationSummary[]
  activeId: string | null
  conversation: AiConversation | null
  loading: boolean
  setActiveId: (id: string | null) => void
  reloadList: () => Promise<void>
  reloadActive: () => Promise<void>
  createNew: (title?: string) => Promise<AiConversation>
  rename: (id: string, title: string) => Promise<void>
  remove: (id: string) => Promise<void>
} {
  const [summaries, setSummaries] = useState<AiConversationSummary[]>([])
  const [activeId, setActiveIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ACTIVE_KEY(module))
    } catch {
      return null
    }
  })
  const [conversation, setConversation] = useState<AiConversation | null>(null)
  const [loading, setLoading] = useState(true)

  const setActiveId = useCallback(
    (id: string | null) => {
      setActiveIdState(id)
      try {
        if (id) sessionStorage.setItem(ACTIVE_KEY(module), id)
        else sessionStorage.removeItem(ACTIVE_KEY(module))
      } catch {
        /* ignore */
      }
    },
    [module]
  )

  const reloadList = useCallback(async () => {
    if (!window.wanmeiAPI?.aiListConversations) {
      setSummaries([])
      return
    }
    const list = await window.wanmeiAPI.aiListConversations(module)
    setSummaries(list)
  }, [module])

  const reloadActive = useCallback(async () => {
    if (!activeId) {
      setConversation(null)
      return
    }
    if (!window.wanmeiAPI?.aiGetConversation) {
      setConversation(null)
      return
    }
    const c = await window.wanmeiAPI.aiGetConversation(activeId)
    setConversation(c)
    if (!c) setActiveId(null)
  }, [activeId, setActiveId])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try {
        if (!window.wanmeiAPI?.aiListConversations) {
          if (!cancelled) {
            setSummaries([])
            setConversation(null)
          }
          return
        }
        const list = await window.wanmeiAPI.aiListConversations(module)
        if (cancelled) return
        setSummaries(list)
        const stored = (() => {
          try {
            return sessionStorage.getItem(ACTIVE_KEY(module))
          } catch {
            return null
          }
        })()
        const nextId =
          (stored && list.some((s) => s.id === stored) && stored) || list[0]?.id || null
        if (nextId) {
          setActiveIdState(nextId)
          const c = await window.wanmeiAPI.aiGetConversation(nextId)
          if (!cancelled) setConversation(c)
        } else {
          setActiveIdState(null)
          setConversation(null)
        }
      } catch (err) {
        console.error('[wanmei] load conversations failed', err)
        if (!cancelled) {
          setSummaries([])
          setConversation(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [module])

  useEffect(() => {
    if (!activeId) {
      setConversation(null)
      return
    }
    if (!window.wanmeiAPI?.aiGetConversation) return
    let cancelled = false
    void window.wanmeiAPI.aiGetConversation(activeId).then((c) => {
      if (!cancelled) setConversation(c)
    })
    return () => {
      cancelled = true
    }
  }, [activeId])

  const createNew = useCallback(
    async (title?: string) => {
      const c = await window.wanmeiAPI.aiCreateConversation({ module, title })
      await reloadList()
      setActiveId(c.id)
      setConversation(c)
      return c
    },
    [module, reloadList, setActiveId]
  )

  const rename = useCallback(
    async (id: string, title: string) => {
      await window.wanmeiAPI.aiRenameConversation(id, title)
      await reloadList()
      if (id === activeId) await reloadActive()
    },
    [activeId, reloadActive, reloadList]
  )

  const remove = useCallback(
    async (id: string) => {
      await window.wanmeiAPI.aiDeleteConversation(id)
      const list = await window.wanmeiAPI.aiListConversations(module)
      setSummaries(list)
      if (activeId === id) {
        const next = list[0]?.id || null
        setActiveId(next)
        if (next) {
          setConversation(await window.wanmeiAPI.aiGetConversation(next))
        } else {
          setConversation(null)
        }
      }
    },
    [activeId, module, setActiveId]
  )

  return {
    summaries,
    activeId,
    conversation,
    loading,
    setActiveId,
    reloadList,
    reloadActive,
    createNew,
    rename,
    remove
  }
}
