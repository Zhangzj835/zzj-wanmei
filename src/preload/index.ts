import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type {
  AudioFormat,
  AuthSession,
  AppConfig,
  BatchResult,
  CloneMode,
  ConvertFormat,
  GpuCapabilities,
  ImageCollageLayout,
  ImageCropMode,
  ImageCropRatio,
  ImageCutoutMode,
  ImageFormat,
  ImageInfo,
  ImageRotateAngle,
  ImageScaleMode,
  ScaleMode,
  TaskProgress,
  ThumbnailMode,
  VideoInfo,
  WatermarkPosition
} from '../shared/types'

export interface WanmeiAPI {
  openVideosDialog: () => Promise<string[]>
  openImagesDialog: () => Promise<string[]>
  openImageDialog: () => Promise<string | null>
  openDirectoryDialog: () => Promise<string | null>
  showItemInFolder: (fullPath: string) => Promise<void>
  probeVideo: (inputPath: string) => Promise<VideoInfo>
  probeImage: (inputPath: string) => Promise<ImageInfo>
  getGpuCapabilities: () => Promise<GpuCapabilities>
  defaultResolutionPath: (
    inputPath: string,
    width: number,
    height: number,
    outputDir?: string
  ) => Promise<string>
  defaultClonePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultCompressPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultExtractAudioPath: (
    inputPath: string,
    format: AudioFormat,
    outputDir?: string
  ) => Promise<string>
  defaultRemoveAudioPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultTrimPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultConvertPath: (
    inputPath: string,
    format: ConvertFormat,
    outputDir?: string
  ) => Promise<string>
  defaultThumbnailPath: (
    inputPath: string,
    mode: ThumbnailMode,
    imageFormat: 'jpg' | 'png',
    outputDir?: string
  ) => Promise<string>
  defaultImageConvertPath: (
    inputPath: string,
    format: ImageFormat,
    outputDir?: string
  ) => Promise<string>
  defaultImageCompressPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageRotatePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageResizePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageWatermarkPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageCropPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageLogoWatermarkPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageStripExifPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultImageCollagePath: (inputPaths: string[], outputDir?: string) => Promise<string>
  defaultImageCutoutPath: (inputPath: string, outputDir?: string) => Promise<string>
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
    mode?: CloneMode
    dropFrameCount?: number
    useGpu?: boolean
  }) => Promise<BatchResult>
  extractAudioBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    format: AudioFormat
    bitrateKbps?: number
  }) => Promise<BatchResult>
  removeAudioBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
  }) => Promise<BatchResult>
  trimBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    startSec: number
    endSec: number
    precise?: boolean
  }) => Promise<BatchResult>
  convertBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    format: ConvertFormat
    preferCopy?: boolean
  }) => Promise<BatchResult>
  thumbnailBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: ThumbnailMode
    timeSec?: number
    intervalSec?: number
    imageFormat?: 'jpg' | 'png'
  }) => Promise<BatchResult>
  imageConvertBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    format: ImageFormat
  }) => Promise<BatchResult>
  imageCompressBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    maxSizeMB?: number
    quality?: number
  }) => Promise<BatchResult>
  imageRotateBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    angle: ImageRotateAngle
    flipHorizontal?: boolean
    flipVertical?: boolean
  }) => Promise<BatchResult>
  imageResizeBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    scaleMode: ImageScaleMode
    width: number
    height?: number
  }) => Promise<BatchResult>
  imageWatermarkBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    text: string
    position: WatermarkPosition
    opacity: number
    fontSize: number
    color: string
  }) => Promise<BatchResult>
  imageCropBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: ImageCropMode
    ratio?: ImageCropRatio
    left?: number
    top?: number
    width?: number
    height?: number
  }) => Promise<BatchResult>
  imageLogoWatermarkBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    logoPath: string
    position: WatermarkPosition
    opacity: number
    scalePercent: number
    margin?: number
  }) => Promise<BatchResult>
  imageStripExifBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
  }) => Promise<BatchResult>
  imageCollage: (payload: {
    inputPaths: string[]
    outputPath: string
    layout: ImageCollageLayout
    gap?: number
    background?: string
    columns?: number
    cellMaxEdge?: number
  }) => Promise<BatchResult>
  imageCutoutBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: ImageCutoutMode
    tolerance?: number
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
  openImagesDialog: () => ipcRenderer.invoke('dialog:openImages'),
  openImageDialog: () => ipcRenderer.invoke('dialog:openImage'),
  openDirectoryDialog: () => ipcRenderer.invoke('dialog:openDirectory'),
  showItemInFolder: (fullPath) => ipcRenderer.invoke('shell:showItem', fullPath),
  probeVideo: (inputPath) => ipcRenderer.invoke('video:probe', inputPath),
  probeImage: (inputPath) => ipcRenderer.invoke('image:probe', inputPath),
  getGpuCapabilities: () => ipcRenderer.invoke('system:getGpuCapabilities'),
  defaultResolutionPath: (inputPath, width, height, outputDir) =>
    ipcRenderer.invoke('video:defaultResolutionPath', inputPath, width, height, outputDir),
  defaultClonePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultClonePath', inputPath, outputDir),
  defaultCompressPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultCompressPath', inputPath, outputDir),
  defaultExtractAudioPath: (inputPath, format, outputDir) =>
    ipcRenderer.invoke('video:defaultExtractAudioPath', inputPath, format, outputDir),
  defaultRemoveAudioPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultRemoveAudioPath', inputPath, outputDir),
  defaultTrimPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultTrimPath', inputPath, outputDir),
  defaultConvertPath: (inputPath, format, outputDir) =>
    ipcRenderer.invoke('video:defaultConvertPath', inputPath, format, outputDir),
  defaultThumbnailPath: (inputPath, mode, imageFormat, outputDir) =>
    ipcRenderer.invoke('video:defaultThumbnailPath', inputPath, mode, imageFormat, outputDir),
  defaultImageConvertPath: (inputPath, format, outputDir) =>
    ipcRenderer.invoke('image:defaultConvertPath', inputPath, format, outputDir),
  defaultImageCompressPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultCompressPath', inputPath, outputDir),
  defaultImageRotatePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultRotatePath', inputPath, outputDir),
  defaultImageResizePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultResizePath', inputPath, outputDir),
  defaultImageWatermarkPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultWatermarkPath', inputPath, outputDir),
  defaultImageCropPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultCropPath', inputPath, outputDir),
  defaultImageLogoWatermarkPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultLogoWatermarkPath', inputPath, outputDir),
  defaultImageStripExifPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultStripExifPath', inputPath, outputDir),
  defaultImageCollagePath: (inputPaths, outputDir) =>
    ipcRenderer.invoke('image:defaultCollagePath', inputPaths, outputDir),
  defaultImageCutoutPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('image:defaultCutoutPath', inputPath, outputDir),
  previewTargetSize: (inputPath, width, height, scaleMode) =>
    ipcRenderer.invoke('video:previewTargetSize', inputPath, width, height, scaleMode),
  changeResolutionBatch: (payload) => ipcRenderer.invoke('video:changeResolutionBatch', payload),
  compressBatch: (payload) => ipcRenderer.invoke('video:compressBatch', payload),
  cloneBatch: (payload) => ipcRenderer.invoke('video:cloneBatch', payload),
  extractAudioBatch: (payload) => ipcRenderer.invoke('video:extractAudioBatch', payload),
  removeAudioBatch: (payload) => ipcRenderer.invoke('video:removeAudioBatch', payload),
  trimBatch: (payload) => ipcRenderer.invoke('video:trimBatch', payload),
  convertBatch: (payload) => ipcRenderer.invoke('video:convertBatch', payload),
  thumbnailBatch: (payload) => ipcRenderer.invoke('video:thumbnailBatch', payload),
  imageConvertBatch: (payload) => ipcRenderer.invoke('image:convertBatch', payload),
  imageCompressBatch: (payload) => ipcRenderer.invoke('image:compressBatch', payload),
  imageRotateBatch: (payload) => ipcRenderer.invoke('image:rotateBatch', payload),
  imageResizeBatch: (payload) => ipcRenderer.invoke('image:resizeBatch', payload),
  imageWatermarkBatch: (payload) => ipcRenderer.invoke('image:watermarkBatch', payload),
  imageCropBatch: (payload) => ipcRenderer.invoke('image:cropBatch', payload),
  imageLogoWatermarkBatch: (payload) => ipcRenderer.invoke('image:logoWatermarkBatch', payload),
  imageStripExifBatch: (payload) => ipcRenderer.invoke('image:stripExifBatch', payload),
  imageCollage: (payload) => ipcRenderer.invoke('image:collage', payload),
  imageCutoutBatch: (payload) => ipcRenderer.invoke('image:cutoutBatch', payload),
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
