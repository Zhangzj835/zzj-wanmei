import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type {
  AuthSession,
  AppConfig,
  BatchResult,
  GpuCapabilities,
  ScaleMode,
  TaskProgress,
  VideoInfo
} from '../shared/types'

export interface WanmeiAPI {
  openVideosDialog: () => Promise<string[]>
  openDirectoryDialog: () => Promise<string | null>
  showItemInFolder: (fullPath: string) => Promise<void>
  probeVideo: (inputPath: string) => Promise<VideoInfo>
  getGpuCapabilities: () => Promise<GpuCapabilities>
  defaultResolutionPath: (
    inputPath: string,
    width: number,
    height: number,
    outputDir?: string
  ) => Promise<string>
  defaultClonePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultCompressPath: (inputPath: string, outputDir?: string) => Promise<string>
  previewTargetSize: (
    inputPath: string,
    width: number,
    height: number,
    scaleMode: ScaleMode
  ) => Promise<{ width: number; height: number }>
  changeResolutionBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    width: number
    height: number
    scaleMode: ScaleMode
    useGpu: boolean
    maxSizeMB?: number
  }) => Promise<BatchResult>
  compressBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    maxSizeMB?: number
    crf?: number
    useGpu: boolean
  }) => Promise<BatchResult>
  cloneBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
  }) => Promise<BatchResult>
  cancelTask: (taskId: string) => Promise<boolean>
  onTaskProgress: (callback: (progress: TaskProgress) => void) => () => void
  getSession: () => Promise<AuthSession>
  getConfig: () => Promise<AppConfig>
  setApiBaseUrl: (url: string) => Promise<AppConfig>
  login: (username: string, password: string) => Promise<AuthSession>
  logout: () => Promise<AuthSession>
}

const api: WanmeiAPI = {
  openVideosDialog: () => ipcRenderer.invoke('dialog:openVideos'),
  openDirectoryDialog: () => ipcRenderer.invoke('dialog:openDirectory'),
  showItemInFolder: (fullPath) => ipcRenderer.invoke('shell:showItem', fullPath),
  probeVideo: (inputPath) => ipcRenderer.invoke('video:probe', inputPath),
  getGpuCapabilities: () => ipcRenderer.invoke('system:getGpuCapabilities'),
  defaultResolutionPath: (inputPath, width, height, outputDir) =>
    ipcRenderer.invoke('video:defaultResolutionPath', inputPath, width, height, outputDir),
  defaultClonePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultClonePath', inputPath, outputDir),
  defaultCompressPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultCompressPath', inputPath, outputDir),
  previewTargetSize: (inputPath, width, height, scaleMode) =>
    ipcRenderer.invoke('video:previewTargetSize', inputPath, width, height, scaleMode),
  changeResolutionBatch: (payload) => ipcRenderer.invoke('video:changeResolutionBatch', payload),
  compressBatch: (payload) => ipcRenderer.invoke('video:compressBatch', payload),
  cloneBatch: (payload) => ipcRenderer.invoke('video:cloneBatch', payload),
  cancelTask: (taskId) => ipcRenderer.invoke('task:cancel', taskId),
  onTaskProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, progress: TaskProgress): void => {
      callback(progress)
    }
    ipcRenderer.on('task:progress', listener)
    return () => ipcRenderer.removeListener('task:progress', listener)
  },
  getSession: () => ipcRenderer.invoke('auth:getSession'),
  getConfig: () => ipcRenderer.invoke('auth:getConfig'),
  setApiBaseUrl: (url) => ipcRenderer.invoke('auth:setApiBaseUrl', url),
  login: (username, password) => ipcRenderer.invoke('auth:login', username, password),
  logout: () => ipcRenderer.invoke('auth:logout')
}

contextBridge.exposeInMainWorld('wanmeiAPI', api)
