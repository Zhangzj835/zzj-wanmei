import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type {
  AiAudioGenerateRequest,
  AiAudioGenerateResult,
  AiCapability,
  AiConversation,
  AiConversationCreateRequest,
  AiConversationModule,
  AiConversationSummary,
  AiConversationTurnRequest,
  AiConversationTurnResult,
  AiDewatermarkRequest,
  AiDewatermarkResult,
  LamaModelStatus,
  LocalImageCatalogStatus,
  LocalImageModelId,
  LocalImageModelStatus,
  AiImageGenerateRequest,
  AiImageGenerateResult,
  AiTranslatePromptRequest,
  AiTranslatePromptResult,
  AiJob,
  AiModelOption,
  AiPingResult,
  AiProviderId,
  AiProviderStatus,
  AiScriptGenerateRequest,
  AiScriptGenerateResult,
  AiVideoGenerateRequest,
  AiVideoGenerateResult,
  AudioCoverMode,
  AudioDenoiseStrength,
  AudioEqPreset,
  AudioFileFormat,
  AudioFormat,
  AudioInfo,
  AudioMixTrack,
  AudioReplaceAlign,
  AudioVolumeMode,
  AccountProfile,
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
  TaskHistoryEntry,
  TaskProgress,
  ThumbnailMode,
  UserSettings,
  VideoCropMode,
  VideoCropRatio,
  VideoInfo,
  VideoRotateAngle,
  VideoWatermarkKind,
  WatermarkPosition
} from '../shared/types'
import type {
  WfGraph,
  WfGraphSummary,
  WfHumanDecision,
  WfNodeType,
  WfRun,
  WfRunSummary,
  WfStartRunRequest,
  WfTemplateInfo,
  WfValidateResult
} from '../shared/workflow-types'

export interface WanmeiAPI {
  openVideosDialog: () => Promise<string[]>
  /** 格式转换：视频 + M4A */
  openConvertInputsDialog: () => Promise<string[]>
  openVideoDialog: () => Promise<string | null>
  openImagesDialog: () => Promise<string[]>
  openImageDialog: () => Promise<string | null>
  openAudiosDialog: () => Promise<string[]>
  openAudioDialog: () => Promise<string | null>
  openDirectoryDialog: () => Promise<string | null>
  showItemInFolder: (fullPath: string) => Promise<void>
  /** 另存为：复制本地文件到用户选择的路径，取消返回 null */
  exportFile: (sourcePath: string, defaultName?: string) => Promise<string | null>
  /** 读取本地文本文件（历史脚本预览等） */
  readTextFile: (fullPath: string) => Promise<string>
  probeVideo: (
    inputPath: string,
    options?: { allowAudioOnly?: boolean }
  ) => Promise<VideoInfo>
  probeImage: (inputPath: string) => Promise<ImageInfo>
  probeAudio: (inputPath: string) => Promise<AudioInfo>
  hasRubberband: () => Promise<boolean>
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
  defaultAudioConvertPath: (
    inputPath: string,
    format: AudioFileFormat,
    outputDir?: string
  ) => Promise<string>
  defaultAudioCompressPath: (
    inputPath: string,
    format?: AudioFileFormat,
    outputDir?: string
  ) => Promise<string>
  defaultAudioTrimPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultAudioMergePath: (
    inputPaths: string[],
    format: AudioFileFormat,
    outputDir?: string
  ) => Promise<string>
  defaultAudioVolumePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultAudioSpeedPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultAudioEqPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultAudioReplaceTrackPath: (videoPath: string, outputDir?: string) => Promise<string>
  defaultAudioMixPath: (
    inputPaths: string[],
    format: AudioFileFormat,
    outputDir?: string
  ) => Promise<string>
  defaultAudioDenoisePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultAudioCoverPath: (
    inputPath: string,
    mode: AudioCoverMode,
    outputDir?: string
  ) => Promise<string>
  defaultAudioRecordPath: (format: AudioFileFormat, outputDir?: string) => Promise<string>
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
  defaultVideoCropPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultVideoRotatePath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultVideoConcatPath: (inputPaths: string[], outputDir?: string) => Promise<string>
  defaultVideoWatermarkPath: (inputPath: string, outputDir?: string) => Promise<string>
  defaultVideoGifPath: (inputPath: string, outputDir?: string) => Promise<string>
  previewVideoFrame: (
    inputPath: string,
    timeSec: number
  ) => Promise<{ dataUrl: string; timeSec: number }>
  videoCropBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: VideoCropMode
    ratio?: VideoCropRatio
    left?: number
    top?: number
    width?: number
    height?: number
  }) => Promise<BatchResult>
  videoRotateBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    angle: VideoRotateAngle
    flipHorizontal?: boolean
    flipVertical?: boolean
    fixOrientation?: boolean
  }) => Promise<BatchResult>
  videoConcat: (payload: {
    inputPaths: string[]
    outputPath: string
  }) => Promise<BatchResult>
  videoWatermarkBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    kind: VideoWatermarkKind
    text?: string
    fontSize?: number
    color?: string
    imagePath?: string
    scalePercent?: number
    position: WatermarkPosition
    opacity: number
    margin?: number
  }) => Promise<BatchResult>
  videoGifBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    startSec: number
    endSec: number
    fps?: number
    maxEdge?: number
  }) => Promise<BatchResult>
  getUserSettings: () => Promise<UserSettings>
  setUserSettings: (partial: Partial<UserSettings>) => Promise<UserSettings>
  listTaskHistory: () => Promise<TaskHistoryEntry[]>
  addTaskHistory: (entry: {
    tool: string
    label: string
    startedAt: number
    finishedAt: number
    successCount: number
    failCount: number
    revealPath?: string
    input?: Record<string, unknown>
    output?: Record<string, unknown>
    error?: string
  }) => Promise<TaskHistoryEntry>
  clearTaskHistory: () => Promise<boolean>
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
  audioConvertBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    format: AudioFileFormat
    bitrateKbps?: number
  }) => Promise<BatchResult>
  audioCompressBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    bitrateKbps?: number
    format?: AudioFileFormat
  }) => Promise<BatchResult>
  audioTrimBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    startSec: number
    endSec: number
    precise?: boolean
    fadeInSec?: number
    fadeOutSec?: number
  }) => Promise<BatchResult>
  audioMerge: (payload: {
    inputPaths: string[]
    outputPath: string
    format?: AudioFileFormat
    bitrateKbps?: number
  }) => Promise<BatchResult>
  audioVolumeBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: AudioVolumeMode
    gainDb?: number
    targetLufs?: number
  }) => Promise<BatchResult>
  audioSpeedBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    speed: number
    changePitch?: boolean
    pitchSemitones?: number
  }) => Promise<BatchResult>
  audioEqBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    preset: AudioEqPreset
    bassDb?: number
    midDb?: number
    trebleDb?: number
  }) => Promise<BatchResult>
  audioReplaceTrackBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    audioPath: string
    align: AudioReplaceAlign
  }) => Promise<BatchResult>
  audioMix: (payload: {
    tracks: AudioMixTrack[]
    outputPath: string
    format?: AudioFileFormat
    bitrateKbps?: number
  }) => Promise<BatchResult>
  audioDenoiseBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    strength: AudioDenoiseStrength
  }) => Promise<BatchResult>
  audioCoverBatch: (payload: {
    items: Array<{ inputPath: string; outputPath: string }>
    mode: AudioCoverMode
    coverImagePath?: string
  }) => Promise<BatchResult>
  writeRecordingTemp: (payload: { buffer: ArrayBuffer; ext?: string }) => Promise<string>
  saveRecording: (payload: {
    tempInputPath: string
    outputPath: string
    format: AudioFileFormat
    bitrateKbps?: number
  }) => Promise<BatchResult>
  cancelTask: (taskId: string) => Promise<boolean>
  onTaskProgress: (callback: (progress: TaskProgress) => void) => () => void
  getSession: () => Promise<AuthSession>
  getConfig: () => Promise<AppConfig>
  setApiBaseUrl: (url: string) => Promise<AppConfig>
  login: (username: string, password: string) => Promise<AuthSession>
  logout: () => Promise<AuthSession>
  getMe: () => Promise<AccountProfile>
  updateProfile: (patch: { displayName?: string }) => Promise<AccountProfile>
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>
  uploadAvatar: () => Promise<AccountProfile | null>
  aiListProviders: () => Promise<AiProviderStatus[]>
  aiListModels: (capability: AiCapability) => Promise<AiModelOption[]>
  aiSetApiKey: (
    providerId: AiProviderId,
    apiKey: string
  ) => Promise<{ id: AiProviderId; configured: boolean; keyHint?: string }>
  aiClearApiKey: (providerId: AiProviderId) => Promise<{ id: AiProviderId; configured: boolean }>
  aiPing: (providerId: AiProviderId) => Promise<AiPingResult>
  aiGetJob: (jobId: string) => Promise<AiJob | null>
  aiListJobs: () => Promise<AiJob[]>
  aiCancelJob: (jobId: string) => Promise<boolean>
  aiGenerateScript: (req: AiScriptGenerateRequest) => Promise<AiScriptGenerateResult>
  aiGenerateImages: (req: AiImageGenerateRequest) => Promise<AiImageGenerateResult>
  aiTranslatePrompt: (req: AiTranslatePromptRequest) => Promise<AiTranslatePromptResult>
  aiGenerateAudio: (req: AiAudioGenerateRequest) => Promise<AiAudioGenerateResult>
  aiGenerateVideo: (req: AiVideoGenerateRequest) => Promise<AiVideoGenerateResult>
  aiListConversations: (module?: AiConversationModule) => Promise<AiConversationSummary[]>
  aiGetConversation: (id: string) => Promise<AiConversation | null>
  aiCreateConversation: (req: AiConversationCreateRequest) => Promise<AiConversation>
  aiRenameConversation: (id: string, title: string) => Promise<AiConversation | null>
  aiDeleteConversation: (id: string) => Promise<boolean>
  aiSendConversationTurn: (req: AiConversationTurnRequest) => Promise<AiConversationTurnResult>
  aiDefaultDewatermarkPath: (inputPath: string, outputDir?: string) => Promise<string>
  aiRemoveWatermark: (req: AiDewatermarkRequest) => Promise<AiDewatermarkResult>
  aiLamaModelStatus: () => Promise<LamaModelStatus>
  aiDownloadLamaModel: (force?: boolean) => Promise<LamaModelStatus>
  onAiLamaModelDownloadProgress: (
    callback: (p: { percent: number; message: string }) => void
  ) => () => void
  aiLocalImageModelStatus: () => Promise<LocalImageCatalogStatus>
  aiDownloadLocalImageModel: (
    modelId: LocalImageModelId,
    force?: boolean
  ) => Promise<LocalImageModelStatus>
  onAiLocalImageModelDownloadProgress: (
    callback: (p: { modelId: LocalImageModelId; percent: number; message: string }) => void
  ) => () => void
  onAiJobProgress: (callback: (job: AiJob) => void) => () => void
  workflowList: () => Promise<WfGraphSummary[]>
  workflowGet: (id: string) => Promise<WfGraph | null>
  workflowSave: (graph: WfGraph) => Promise<WfGraph>
  workflowDelete: (id: string) => Promise<boolean>
  workflowListTemplates: () => Promise<WfTemplateInfo[]>
  workflowCreateFromTemplate: (templateId: string) => Promise<WfGraph>
  workflowCreateBlank: (name?: string) => Promise<WfGraph>
  workflowDefaultNodeData: (type: WfNodeType) => Promise<Record<string, unknown>>
  workflowValidateGraph: (graph: WfGraph) => Promise<WfValidateResult>
  workflowRun: (req: WfStartRunRequest) => Promise<WfRun>
  workflowCancel: (runId: string) => Promise<boolean>
  workflowGetRun: (runId: string) => Promise<WfRun | null>
  workflowListRuns: (limit?: number) => Promise<WfRunSummary[]>
  workflowHumanDecision: (runId: string, decision: WfHumanDecision) => Promise<boolean>
  onWorkflowRunProgress: (callback: (run: WfRun) => void) => () => void
}

const api: WanmeiAPI = {
  openVideosDialog: () => ipcRenderer.invoke('dialog:openVideos'),
  openConvertInputsDialog: () => ipcRenderer.invoke('dialog:openConvertInputs'),
  openVideoDialog: () => ipcRenderer.invoke('dialog:openVideo'),
  openImagesDialog: () => ipcRenderer.invoke('dialog:openImages'),
  openImageDialog: () => ipcRenderer.invoke('dialog:openImage'),
  openAudiosDialog: () => ipcRenderer.invoke('dialog:openAudios'),
  openAudioDialog: () => ipcRenderer.invoke('dialog:openAudio'),
  openDirectoryDialog: () => ipcRenderer.invoke('dialog:openDirectory'),
  showItemInFolder: (fullPath) => ipcRenderer.invoke('shell:showItem', fullPath),
  exportFile: (sourcePath, defaultName) =>
    ipcRenderer.invoke('dialog:exportFile', sourcePath, defaultName),
  readTextFile: (fullPath) => ipcRenderer.invoke('fs:readTextFile', fullPath),
  probeVideo: (inputPath, options) => ipcRenderer.invoke('video:probe', inputPath, options),
  probeImage: (inputPath) => ipcRenderer.invoke('image:probe', inputPath),
  probeAudio: (inputPath) => ipcRenderer.invoke('audio:probe', inputPath),
  hasRubberband: () => ipcRenderer.invoke('audio:hasRubberband'),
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
  defaultAudioConvertPath: (inputPath, format, outputDir) =>
    ipcRenderer.invoke('audio:defaultConvertPath', inputPath, format, outputDir),
  defaultAudioCompressPath: (inputPath, format, outputDir) =>
    ipcRenderer.invoke('audio:defaultCompressPath', inputPath, format, outputDir),
  defaultAudioTrimPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultTrimPath', inputPath, outputDir),
  defaultAudioMergePath: (inputPaths, format, outputDir) =>
    ipcRenderer.invoke('audio:defaultMergePath', inputPaths, format, outputDir),
  defaultAudioVolumePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultVolumePath', inputPath, outputDir),
  defaultAudioSpeedPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultSpeedPath', inputPath, outputDir),
  defaultAudioEqPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultEqPath', inputPath, outputDir),
  defaultAudioReplaceTrackPath: (videoPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultReplaceTrackPath', videoPath, outputDir),
  defaultAudioMixPath: (inputPaths, format, outputDir) =>
    ipcRenderer.invoke('audio:defaultMixPath', inputPaths, format, outputDir),
  defaultAudioDenoisePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('audio:defaultDenoisePath', inputPath, outputDir),
  defaultAudioCoverPath: (inputPath, mode, outputDir) =>
    ipcRenderer.invoke('audio:defaultCoverPath', inputPath, mode, outputDir),
  defaultAudioRecordPath: (format, outputDir) =>
    ipcRenderer.invoke('audio:defaultRecordPath', format, outputDir),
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
  defaultVideoCropPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultCropPath', inputPath, outputDir),
  defaultVideoRotatePath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultRotatePath', inputPath, outputDir),
  defaultVideoConcatPath: (inputPaths, outputDir) =>
    ipcRenderer.invoke('video:defaultConcatPath', inputPaths, outputDir),
  defaultVideoWatermarkPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultWatermarkPath', inputPath, outputDir),
  defaultVideoGifPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('video:defaultGifPath', inputPath, outputDir),
  previewVideoFrame: (inputPath, timeSec) =>
    ipcRenderer.invoke('video:previewFrame', inputPath, timeSec),
  videoCropBatch: (payload) => ipcRenderer.invoke('video:cropBatch', payload),
  videoRotateBatch: (payload) => ipcRenderer.invoke('video:rotateBatch', payload),
  videoConcat: (payload) => ipcRenderer.invoke('video:concat', payload),
  videoWatermarkBatch: (payload) => ipcRenderer.invoke('video:watermarkBatch', payload),
  videoGifBatch: (payload) => ipcRenderer.invoke('video:gifBatch', payload),
  getUserSettings: () => ipcRenderer.invoke('settings:get'),
  setUserSettings: (partial) => ipcRenderer.invoke('settings:set', partial),
  listTaskHistory: () => ipcRenderer.invoke('history:list'),
  addTaskHistory: (entry) => ipcRenderer.invoke('history:add', entry),
  clearTaskHistory: () => ipcRenderer.invoke('history:clear'),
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
  audioConvertBatch: (payload) => ipcRenderer.invoke('audio:convertBatch', payload),
  audioCompressBatch: (payload) => ipcRenderer.invoke('audio:compressBatch', payload),
  audioTrimBatch: (payload) => ipcRenderer.invoke('audio:trimBatch', payload),
  audioMerge: (payload) => ipcRenderer.invoke('audio:merge', payload),
  audioVolumeBatch: (payload) => ipcRenderer.invoke('audio:volumeBatch', payload),
  audioSpeedBatch: (payload) => ipcRenderer.invoke('audio:speedBatch', payload),
  audioEqBatch: (payload) => ipcRenderer.invoke('audio:eqBatch', payload),
  audioReplaceTrackBatch: (payload) => ipcRenderer.invoke('audio:replaceTrackBatch', payload),
  audioMix: (payload) => ipcRenderer.invoke('audio:mix', payload),
  audioDenoiseBatch: (payload) => ipcRenderer.invoke('audio:denoiseBatch', payload),
  audioCoverBatch: (payload) => ipcRenderer.invoke('audio:coverBatch', payload),
  writeRecordingTemp: (payload) => ipcRenderer.invoke('audio:writeRecordingTemp', payload),
  saveRecording: (payload) => ipcRenderer.invoke('audio:saveRecording', payload),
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
  logout: () => ipcRenderer.invoke('auth:logout'),
  getMe: () => ipcRenderer.invoke('auth:getMe'),
  updateProfile: (patch) => ipcRenderer.invoke('auth:updateProfile', patch),
  changePassword: (oldPassword, newPassword) =>
    ipcRenderer.invoke('auth:changePassword', oldPassword, newPassword),
  uploadAvatar: () => ipcRenderer.invoke('auth:uploadAvatar'),
  aiListProviders: () => ipcRenderer.invoke('ai:listProviders'),
  aiListModels: (capability) => ipcRenderer.invoke('ai:listModels', capability),
  aiSetApiKey: (providerId, apiKey) => ipcRenderer.invoke('ai:setApiKey', providerId, apiKey),
  aiClearApiKey: (providerId) => ipcRenderer.invoke('ai:clearApiKey', providerId),
  aiPing: (providerId) => ipcRenderer.invoke('ai:ping', providerId),
  aiGetJob: (jobId) => ipcRenderer.invoke('ai:getJob', jobId),
  aiListJobs: () => ipcRenderer.invoke('ai:listJobs'),
  aiCancelJob: (jobId) => ipcRenderer.invoke('ai:cancelJob', jobId),
  aiGenerateScript: (req) => ipcRenderer.invoke('ai:generateScript', req),
  aiGenerateImages: (req) => ipcRenderer.invoke('ai:generateImages', req),
  aiTranslatePrompt: (req) => ipcRenderer.invoke('ai:translatePrompt', req),
  aiGenerateAudio: (req) => ipcRenderer.invoke('ai:generateAudio', req),
  aiGenerateVideo: (req) => ipcRenderer.invoke('ai:generateVideo', req),
  aiListConversations: (module) => ipcRenderer.invoke('ai:listConversations', module),
  aiGetConversation: (id) => ipcRenderer.invoke('ai:getConversation', id),
  aiCreateConversation: (req) => ipcRenderer.invoke('ai:createConversation', req),
  aiRenameConversation: (id, title) => ipcRenderer.invoke('ai:renameConversation', id, title),
  aiDeleteConversation: (id) => ipcRenderer.invoke('ai:deleteConversation', id),
  aiSendConversationTurn: (req) => ipcRenderer.invoke('ai:sendConversationTurn', req),
  aiDefaultDewatermarkPath: (inputPath, outputDir) =>
    ipcRenderer.invoke('ai:defaultDewatermarkPath', inputPath, outputDir),
  aiRemoveWatermark: (req) => ipcRenderer.invoke('ai:removeWatermark', req),
  aiLamaModelStatus: () => ipcRenderer.invoke('ai:lamaModelStatus'),
  aiDownloadLamaModel: (force) => ipcRenderer.invoke('ai:downloadLamaModel', force),
  onAiLamaModelDownloadProgress: (callback) => {
    const listener = (
      _event: IpcRendererEvent,
      p: { percent: number; message: string }
    ): void => {
      callback(p)
    }
    ipcRenderer.on('ai:lamaModelDownloadProgress', listener)
    return () => ipcRenderer.removeListener('ai:lamaModelDownloadProgress', listener)
  },
  aiLocalImageModelStatus: () => ipcRenderer.invoke('ai:localImageModelStatus'),
  aiDownloadLocalImageModel: (modelId, force) =>
    ipcRenderer.invoke('ai:downloadLocalImageModel', modelId, force),
  onAiLocalImageModelDownloadProgress: (callback) => {
    const listener = (
      _event: IpcRendererEvent,
      p: { modelId: LocalImageModelId; percent: number; message: string }
    ): void => {
      callback(p)
    }
    ipcRenderer.on('ai:localImageModelDownloadProgress', listener)
    return () => ipcRenderer.removeListener('ai:localImageModelDownloadProgress', listener)
  },
  onAiJobProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, job: AiJob): void => {
      callback(job)
    }
    ipcRenderer.on('ai:jobProgress', listener)
    return () => ipcRenderer.removeListener('ai:jobProgress', listener)
  },
  workflowList: () => ipcRenderer.invoke('workflow:list'),
  workflowGet: (id) => ipcRenderer.invoke('workflow:get', id),
  workflowSave: (graph) => ipcRenderer.invoke('workflow:save', graph),
  workflowDelete: (id) => ipcRenderer.invoke('workflow:delete', id),
  workflowListTemplates: () => ipcRenderer.invoke('workflow:listTemplates'),
  workflowCreateFromTemplate: (templateId) =>
    ipcRenderer.invoke('workflow:createFromTemplate', templateId),
  workflowCreateBlank: (name) => ipcRenderer.invoke('workflow:createBlank', name),
  workflowDefaultNodeData: (type) => ipcRenderer.invoke('workflow:defaultNodeData', type),
  workflowValidateGraph: (graph) => ipcRenderer.invoke('workflow:validateGraph', graph),
  workflowRun: (req) => ipcRenderer.invoke('workflow:run', req),
  workflowCancel: (runId) => ipcRenderer.invoke('workflow:cancel', runId),
  workflowGetRun: (runId) => ipcRenderer.invoke('workflow:getRun', runId),
  workflowListRuns: (limit) => ipcRenderer.invoke('workflow:listRuns', limit),
  workflowHumanDecision: (runId, decision) =>
    ipcRenderer.invoke('workflow:humanDecision', runId, decision),
  onWorkflowRunProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, run: WfRun): void => {
      callback(run)
    }
    ipcRenderer.on('workflow:runProgress', listener)
    return () => ipcRenderer.removeListener('workflow:runProgress', listener)
  }
}

contextBridge.exposeInMainWorld('wanmeiAPI', api)
