import type {
  AiConversation,
  AiConversationCreateRequest,
  AiConversationModule,
  AiConversationSummary,
  AiConversationTurnRequest,
  AppConfig,
  AuthSession,
  TaskHistoryEntry,
  UserSettings
} from '../../../shared/types'

type WanmeiAPI = Window['wanmeiAPI']

/**
 * 浏览器预览：没有 Electron preload 时挂上可导航 UI 的 mock。
 * 会话列表用 localStorage；真实文件/AI/IPC 操作会友好拒绝。
 */

const CONV_KEY = 'wanmei-browser-conversations'
const SETTINGS_KEY = 'wanmei-browser-settings'

type ConvStore = AiConversation[]

function loadConversations(): ConvStore {
  try {
    const raw = JSON.parse(localStorage.getItem(CONV_KEY) || '[]') as ConvStore
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function saveConversations(list: ConvStore): void {
  localStorage.setItem(CONV_KEY, JSON.stringify(list))
}

function toSummary(c: AiConversation): AiConversationSummary {
  const lastUser = [...c.messages].reverse().find((m) => m.role === 'user')
  return {
    id: c.id,
    module: c.module,
    title: c.title,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
    preview: lastUser?.content?.slice(0, 80)
  }
}

function defaultSettings(): UserSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<UserSettings>
    return {
      defaultOutputDir: typeof raw.defaultOutputDir === 'string' ? raw.defaultOutputDir : '',
      preferGpu: typeof raw.preferGpu === 'boolean' ? raw.preferGpu : true,
      aiCredentialMode: raw.aiCredentialMode === 'preferAccount' ? 'preferAccount' : 'preferUserKey',
      aiDefaultModels:
        raw.aiDefaultModels && typeof raw.aiDefaultModels === 'object' ? raw.aiDefaultModels : {}
    }
  } catch {
    return {
      defaultOutputDir: '',
      preferGpu: true,
      aiCredentialMode: 'preferUserKey',
      aiDefaultModels: {}
    }
  }
}

function guestSession(): AuthSession {
  return {
    authenticated: false,
    userId: null,
    displayName: '浏览器预览',
    mode: 'guest',
    accessToken: null,
    avatarUrl: null,
    balance: null
  }
}

function unsupported(name: string): (..._args: unknown[]) => Promise<never> {
  return async () => {
    throw new Error(`浏览器预览不支持「${name}」，请使用 Electron 客户端（npm run dev）`)
  }
}

export function isBrowserPreview(): boolean {
  return Boolean(
    (window as Window & { __WANMEI_BROWSER_PREVIEW__?: boolean }).__WANMEI_BROWSER_PREVIEW__
  )
}

export function installWanmeiBrowserMock(): void {
  if (typeof window === 'undefined') return
  if (window.wanmeiAPI) return

  const noopUnsub = (): (() => void) => () => undefined

  const handlers: Partial<WanmeiAPI> = {
    getSession: async () => guestSession(),
    getConfig: async (): Promise<AppConfig> => ({ apiBaseUrl: '' }),
    getUserSettings: async () => defaultSettings(),
    setUserSettings: async (partial) => {
      const next = { ...defaultSettings(), ...partial }
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      return next
    },
    listTaskHistory: async (): Promise<TaskHistoryEntry[]> => [],
    clearTaskHistory: async () => true,
    addTaskHistory: async (entry) => ({
      id: crypto.randomUUID(),
      ...entry
    }),

    aiListProviders: async () => [
      {
        id: 'local',
        label: '本地',
        capabilities: ['image'],
        configured: true,
        keyHint: '本地 ONNX'
      }
    ],
    aiListModels: async (capability) =>
      capability === 'image'
        ? [
            {
              id: 'local:realistic-vision-v6',
              label: '本地 · Realistic Vision V6（人像推荐）',
              providerId: 'local',
              capability: 'image'
            },
            {
              id: 'local:epicrealism',
              label: '本地 · epiCRealism（场景写实）',
              providerId: 'local',
              capability: 'image'
            },
            {
              id: 'local:sd-turbo',
              label: '本地 · SD-Turbo（快速草稿）',
              providerId: 'local',
              capability: 'image'
            },
            {
              id: 'local:sd-1.5-fp16',
              label: '本地 · SD 1.5 FP16（通用）',
              providerId: 'local',
              capability: 'image'
            }
          ]
        : [],
    aiListJobs: async () => [],
    aiGetJob: async () => null,
    aiCancelJob: async () => false,
    aiSetApiKey: async (providerId) => ({ id: providerId, configured: false }),
    aiClearApiKey: async (providerId) => ({ id: providerId, configured: false }),
    aiPing: async (providerId) => ({
      ok: false,
      providerId,
      message: '浏览器预览无法探测 Key'
    }),
    aiLocalImageModelStatus: async () => ({
      models: [
        {
          id: 'realistic-vision-v6',
          label: 'Realistic Vision V6',
          ready: false,
          path: '',
          sizeBytes: 0,
          expectedBytes: 4_300_000_000,
          supportsImg2Img: true,
          description: '浏览器预览无法下载本地模型'
        },
        {
          id: 'epicrealism',
          label: 'epiCRealism',
          ready: false,
          path: '',
          sizeBytes: 0,
          expectedBytes: 4_270_000_000,
          supportsImg2Img: true,
          description: '浏览器预览无法下载本地模型'
        },
        {
          id: 'sd-turbo',
          label: 'SD-Turbo',
          ready: false,
          path: '',
          sizeBytes: 0,
          expectedBytes: 2_470_000_000,
          supportsImg2Img: false,
          description: '浏览器预览无法下载本地模型'
        },
        {
          id: 'sd-1.5-fp16',
          label: 'SD 1.5 FP16',
          ready: false,
          path: '',
          sizeBytes: 0,
          expectedBytes: 2_200_000_000,
          supportsImg2Img: true,
          description: '浏览器预览无法下载本地模型'
        }
      ]
    }),
    aiDownloadLocalImageModel: unsupported('下载本地生图模型'),
    onAiLocalImageModelDownloadProgress: noopUnsub,
    aiTranslatePrompt: unsupported('中译英'),

    aiListConversations: async (module?: AiConversationModule) =>
      loadConversations()
        .filter((c) => (module ? c.module === module : true))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(toSummary),
    aiGetConversation: async (id) => loadConversations().find((c) => c.id === id) ?? null,
    aiCreateConversation: async (req: AiConversationCreateRequest) => {
      const now = Date.now()
      const label =
        req.module === 'script'
          ? '视频脚本'
          : req.module === 'script_image'
            ? '图片脚本'
            : req.module === 'script_audio'
              ? '音频脚本'
              : req.module === 'chat'
                ? '日常对话'
                : req.module === 'image'
                  ? '图片会话'
                  : req.module === 'video'
                    ? '视频会话'
                    : '配音会话'
      const c: AiConversation = {
        id: crypto.randomUUID(),
        module: req.module,
        title: (req.title || '').trim() || `${label} ${new Date(now).toLocaleString('zh-CN')}`,
        createdAt: now,
        updatedAt: now,
        providerId: req.providerId,
        model: req.model,
        settings: req.settings,
        messages: []
      }
      saveConversations([c, ...loadConversations()].slice(0, 200))
      return c
    },
    aiRenameConversation: async (id, title) => {
      const list = loadConversations()
      const idx = list.findIndex((c) => c.id === id)
      if (idx < 0) return null
      list[idx] = { ...list[idx], title: title.trim() || list[idx].title, updatedAt: Date.now() }
      saveConversations(list)
      return list[idx]
    },
    aiDeleteConversation: async (id) => {
      const list = loadConversations()
      const next = list.filter((c) => c.id !== id)
      if (next.length === list.length) return false
      saveConversations(next)
      return true
    },
    aiSendConversationTurn: async (_req: AiConversationTurnRequest) => {
      throw new Error('浏览器预览无法调用 AI，请在 Electron 窗口中发送')
    },

    onTaskProgress: noopUnsub,
    onAiJobProgress: noopUnsub,
    onWorkflowRunProgress: noopUnsub,

    workflowList: async () => [],
    workflowListTemplates: async () => [],
    workflowListRuns: async () => [],
    workflowGet: async () => null,
    workflowGetRun: async () => null,
    workflowDelete: async () => false,
    workflowCancel: async () => false,
    workflowHumanDecision: async () => false,
    workflowCreateBlank: unsupported('新建工作流'),
    workflowCreateFromTemplate: unsupported('从模板新建工作流'),
    workflowSave: unsupported('保存工作流'),
    workflowRun: unsupported('运行工作流'),
    workflowValidateGraph: async () => ({
      ok: false,
      issues: [{ path: '', message: '浏览器预览无法校验工作流' }]
    }),
    workflowDefaultNodeData: async () => ({}),

    openVideosDialog: async () => [],
    openConvertInputsDialog: async () => [],
    openVideoDialog: async () => null,
    openImagesDialog: async () => [],
    openImageDialog: async () => null,
    openAudiosDialog: async () => [],
    openAudioDialog: async () => null,
    openDirectoryDialog: async () => null,
    showItemInFolder: async () => undefined,
    exportFile: async () => null,
    cancelTask: async () => false,
    getGpuCapabilities: async () => ({
      hasGpu: false,
      gpuNames: [],
      ffmpegSupportsHw: false,
      preferredEncoder: null,
      preferredHwaccel: null,
      recommendGpu: false,
      summary: '浏览器预览'
    }),
    hasRubberband: async () => false
  }

  const api = new Proxy(handlers as WanmeiAPI, {
    get(target, prop, receiver) {
      if (typeof prop === 'symbol') return Reflect.get(target, prop, receiver)
      const key = prop as keyof WanmeiAPI
      const value = target[key]
      if (value !== undefined) return value
      if (typeof key === 'string' && key.startsWith('on')) return noopUnsub
      return unsupported(String(key))
    }
  })

  window.wanmeiAPI = api
  ;(window as Window & { __WANMEI_BROWSER_PREVIEW__?: boolean }).__WANMEI_BROWSER_PREVIEW__ = true
  console.info('[wanmei] 浏览器预览模式：UI 可浏览；文件/AI 请用 Electron 客户端')
}
