import { app, BrowserWindow, shell, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { setupApplicationMenu } from './menu'
import {
  registerMediaProtocolHandler,
  registerMediaSchemePrivileged
} from './services/media-protocol'

registerMediaSchemePrivileged()
import {
  changePassword,
  getConfig,
  getMe,
  getSession,
  loadPersistedAuth,
  login,
  logout,
  setApiBaseUrl,
  updateProfile,
  uploadAvatar
} from './services/auth'
import {
  changeResolution,
  computeTargetSize,
  defaultResolutionOutputPath,
  probeVideo
} from './services/video-resolution'
import { cloneVideo, defaultCloneOutputPath } from './services/video-clone'
import { compressVideo, defaultCompressOutputPath } from './services/video-compress'
import {
  defaultExtractAudioOutputPath,
  extractAudio
} from './services/video-extract-audio'
import {
  defaultRemoveAudioOutputPath,
  removeAudio
} from './services/video-remove-audio'
import { defaultTrimOutputPath, trimVideo } from './services/video-trim'
import { convertVideo, defaultConvertOutputPath } from './services/video-convert'
import {
  defaultThumbnailOutputPath,
  extractThumbnails
} from './services/video-thumbnail'
import { cropVideo, defaultVideoCropOutputPath } from './services/video-crop'
import { rotateVideo, defaultVideoRotateOutputPath } from './services/video-rotate'
import { concatVideos, defaultVideoConcatOutputPath } from './services/video-concat'
import { watermarkVideo, defaultVideoWatermarkOutputPath } from './services/video-watermark'
import { exportVideoGif, defaultVideoGifOutputPath } from './services/video-gif'
import { previewVideoFrame } from './services/video-frame-preview'
import { getUserSettings, setUserSettings } from './services/user-settings'
import { addTaskHistory, clearTaskHistory, listTaskHistory } from './services/task-history'
import { cancelBatchTask, runBatchTask } from './services/batch-runner'
import { registerAiIpc } from './services/ai/register-ipc'
import { registerWorkflowIpc } from './services/workflow/register-ipc'
import { cancelAiJob } from './services/ai/ai-job-runner'
import { detectGpuCapabilities } from './services/gpu'
import { probeImage } from './services/image-probe'
import { convertImage, defaultImageConvertOutputPath } from './services/image-convert'
import { compressImage, defaultImageCompressOutputPath } from './services/image-compress'
import { rotateImage, defaultImageRotateOutputPath } from './services/image-rotate'
import { resizeImage, defaultImageResizeOutputPath } from './services/image-resize'
import { watermarkImage, defaultImageWatermarkOutputPath } from './services/image-watermark'
import { cropImage, defaultImageCropOutputPath } from './services/image-crop'
import {
  logoWatermarkImage,
  defaultImageLogoWatermarkOutputPath
} from './services/image-logo-watermark'
import { stripImageExif, defaultImageStripExifOutputPath } from './services/image-strip-exif'
import { collageImages, defaultImageCollageOutputPath } from './services/image-collage'
import { cutoutImage, defaultImageCutoutOutputPath } from './services/image-cutout'
import { probeAudio } from './services/audio-probe'
import { convertAudio, defaultAudioConvertOutputPath } from './services/audio-convert'
import {
  compressAudio,
  defaultAudioCompressOutputPath,
  audioCompressExtForInput
} from './services/audio-compress'
import { trimAudio, defaultAudioTrimOutputPath } from './services/audio-trim'
import {
  mergeAudio,
  defaultAudioMergePathWithFormat
} from './services/audio-merge'
import { adjustAudioVolume, defaultAudioVolumeOutputPath } from './services/audio-volume'
import {
  changeAudioSpeed,
  defaultAudioSpeedOutputPath,
  hasRubberbandFilter
} from './services/audio-speed'
import { equalizeAudio, defaultAudioEqOutputPath } from './services/audio-eq'
import {
  replaceVideoAudioTrack,
  defaultAudioReplaceTrackOutputPath
} from './services/audio-replace-track'
import { mixAudio, defaultAudioMixOutputPath } from './services/audio-mix'
import { denoiseAudio, defaultAudioDenoiseOutputPath } from './services/audio-denoise'
import { processAudioCover, defaultAudioCoverOutputPath } from './services/audio-cover'
import {
  writeRecordingTemp,
  saveRecordingAsAudio,
  defaultAudioRecordOutputPath,
  ensureParentDir
} from './services/audio-record'
import type {
  AudioCoverMode,
  AudioDenoiseStrength,
  AudioEqPreset,
  AudioFileFormat,
  AudioFormat,
  AudioMixTrack,
  AudioReplaceAlign,
  AudioVolumeMode,
  CloneMode,
  ConvertFormat,
  ImageCollageLayout,
  ImageCropMode,
  ImageCropRatio,
  ImageCutoutMode,
  ImageFormat,
  ImageRotateAngle,
  ImageScaleMode,
  ScaleMode,
  ThumbnailMode,
  UserSettings,
  VideoCropMode,
  VideoCropRatio,
  VideoRotateAngle,
  VideoWatermarkKind,
  WatermarkPosition
} from '../shared/types'

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'flv', 'm4v', 'wmv']

const VIDEO_FILTERS = [
  {
    name: '视频',
    extensions: VIDEO_EXTENSIONS
  }
]

/** 格式转换：视频 + M4A（纯音频封装为 MP4 等） */
const CONVERT_INPUT_FILTERS = [
  {
    name: '视频与 M4A',
    extensions: [...VIDEO_EXTENSIONS, 'm4a']
  },
  {
    name: '视频',
    extensions: VIDEO_EXTENSIONS
  },
  {
    name: 'M4A 音频',
    extensions: ['m4a']
  }
]

const IMAGE_FILTERS = [
  {
    name: '图片',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tif', 'tiff', 'heic', 'heif']
  }
]

const AUDIO_FILTERS = [
  {
    name: '音频',
    extensions: ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'oga', 'aac', 'wma', 'opus']
  }
]

function resolveAppIcon(): string {
  // Packaged: electron-builder copies resources/icon.png → process.resourcesPath
  // Dev: project root resources/icon.png（与 ffmpeg 资源路径约定一致）
  if (app.isPackaged) {
    return join(process.resourcesPath, 'icon.png')
  }
  return join(process.cwd(), 'resources', 'icon.png')
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: '万媒',
    icon: resolveAppIcon(),
    backgroundColor: '#F8FAFC',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle('dialog:openVideos', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择视频文件（可多选）',
      properties: ['openFile', 'multiSelections'],
      filters: VIDEO_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return []
    return result.filePaths
  })

  ipcMain.handle('dialog:openConvertInputs', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择要转换的文件（可多选）',
      properties: ['openFile', 'multiSelections'],
      filters: CONVERT_INPUT_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return []
    return result.filePaths
  })

  ipcMain.handle('dialog:openVideo', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择视频文件',
      properties: ['openFile'],
      filters: VIDEO_FILTERS
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:openImages', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择图片文件（可多选）',
      properties: ['openFile', 'multiSelections'],
      filters: IMAGE_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return []
    return result.filePaths
  })

  ipcMain.handle('dialog:openImage', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择图片',
      properties: ['openFile'],
      filters: IMAGE_FILTERS
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:openDirectory', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择输出目录',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:openAudios', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择音频文件（可多选）',
      properties: ['openFile', 'multiSelections'],
      filters: AUDIO_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return []
    return result.filePaths
  })

  ipcMain.handle('dialog:openAudio', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择音频文件',
      properties: ['openFile'],
      filters: AUDIO_FILTERS
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('shell:showItem', async (_e, fullPath: string) => {
    shell.showItemInFolder(fullPath)
  })

  ipcMain.handle('dialog:exportFile', async (_e, sourcePath: string, defaultName?: string) => {
    const { basename, extname } = await import('path')
    const { copyFileSync, existsSync } = await import('fs')
    if (!sourcePath || !existsSync(sourcePath)) {
      throw new Error('源文件不存在')
    }
    const ext = extname(sourcePath).replace(/^\./, '') || 'png'
    const result = await dialog.showSaveDialog({
      title: '导出文件',
      defaultPath: defaultName || basename(sourcePath),
      filters: [
        { name: '图片', extensions: [ext, 'png', 'jpg', 'jpeg', 'webp'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePath) return null
    copyFileSync(sourcePath, result.filePath)
    return result.filePath
  })

  ipcMain.handle('fs:readTextFile', async (_e, fullPath: string) => {
    const { existsSync, readFileSync, statSync } = await import('fs')
    if (!fullPath || typeof fullPath !== 'string') {
      throw new Error('路径无效')
    }
    if (!existsSync(fullPath)) {
      throw new Error('文件不存在')
    }
    const size = statSync(fullPath).size
    if (size > 2_000_000) {
      throw new Error('文件过大，无法预览')
    }
    return readFileSync(fullPath, 'utf8')
  })

  ipcMain.handle(
    'video:probe',
    async (_e, inputPath: string, options?: { allowAudioOnly?: boolean }) => {
      return probeVideo(inputPath, options)
    }
  )

  ipcMain.handle(
    'video:defaultResolutionPath',
    (_e, inputPath: string, w: number, h: number, outputDir?: string) => {
      return defaultResolutionOutputPath(inputPath, w, h, outputDir)
    }
  )

  ipcMain.handle('video:defaultClonePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultCloneOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:defaultCompressPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultCompressOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'video:defaultExtractAudioPath',
    (_e, inputPath: string, format: AudioFormat, outputDir?: string) => {
      return defaultExtractAudioOutputPath(inputPath, format, outputDir)
    }
  )

  ipcMain.handle('video:defaultRemoveAudioPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultRemoveAudioOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:defaultTrimPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultTrimOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'video:defaultConvertPath',
    (_e, inputPath: string, format: ConvertFormat, outputDir?: string) => {
      return defaultConvertOutputPath(inputPath, format, outputDir)
    }
  )

  ipcMain.handle(
    'video:defaultThumbnailPath',
    (
      _e,
      inputPath: string,
      mode: ThumbnailMode,
      imageFormat: 'jpg' | 'png',
      outputDir?: string
    ) => {
      return defaultThumbnailOutputPath(inputPath, mode, imageFormat, outputDir)
    }
  )

  ipcMain.handle(
    'video:previewTargetSize',
    async (_e, inputPath: string, width: number, height: number, scaleMode: ScaleMode) => {
      const info = await probeVideo(inputPath)
      return computeTargetSize(info.width, info.height, width, height, scaleMode)
    }
  )

  ipcMain.handle('system:getGpuCapabilities', async () => {
    return detectGpuCapabilities()
  })

  ipcMain.handle(
    'video:changeResolutionBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        width: number
        height: number
        scaleMode: ScaleMode
        useGpu: boolean
        maxSizeMB?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '处理中', async (item, onProgress, signal) => {
        const result = await changeResolution(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            width: payload.width,
            height: payload.height,
            scaleMode: payload.scaleMode,
            useGpu: payload.useGpu,
            maxSizeMB: payload.maxSizeMB
          },
          onProgress,
          signal
        )
        return {
          outputPath: item.outputPath,
          sizeAfter: result.sizeAfter,
          compressed: result.compressedForSize
        }
      })
    }
  )

  ipcMain.handle(
    'video:compressBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        maxSizeMB?: number
        crf?: number
        useGpu: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '压缩中', async (item, onProgress, signal) => {
        const result = await compressVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            maxSizeMB: payload.maxSizeMB,
            crf: payload.crf,
            useGpu: payload.useGpu
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeBefore: result.sizeBefore,
          sizeAfter: result.sizeAfter,
          compressed: result.compressed
        }
      })
    }
  )

  ipcMain.handle(
    'video:cloneBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode?: CloneMode
        dropFrameCount?: number
        useGpu?: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '克隆中', async (item, onProgress, signal) => {
        const result = await cloneVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            dropFrameCount: payload.dropFrameCount,
            useGpu: payload.useGpu
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          md5Before: result.md5Before,
          md5After: result.md5After
        }
      })
    }
  )

  ipcMain.handle(
    'video:extractAudioBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        format: AudioFormat
        bitrateKbps?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '提取中', async (item, onProgress, signal) => {
        const result = await extractAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            format: payload.format,
            bitrateKbps: payload.bitrateKbps
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'video:removeAudioBatch',
    async (event, payload: { items: Array<{ inputPath: string; outputPath: string }> }) => {
      return runBatchTask(event, payload.items, '去音轨中', async (item, onProgress, signal) => {
        const result = await removeAudio(
          { inputPath: item.inputPath, outputPath: item.outputPath },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeBefore: result.sizeBefore,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'video:trimBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        startSec: number
        endSec: number
        precise?: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '截取中', async (item, onProgress, signal) => {
        const result = await trimVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            startSec: payload.startSec,
            endSec: payload.endSec,
            precise: payload.precise
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'video:convertBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        format: ConvertFormat
        preferCopy?: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '转换中', async (item, onProgress, signal) => {
        const result = await convertVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            format: payload.format,
            preferCopy: payload.preferCopy
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter,
          compressed: !result.copied
        }
      })
    }
  )

  ipcMain.handle(
    'video:thumbnailBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: ThumbnailMode
        timeSec?: number
        intervalSec?: number
        imageFormat?: 'jpg' | 'png'
      }
    ) => {
      return runBatchTask(event, payload.items, '截图中', async (item, onProgress, signal) => {
        const result = await extractThumbnails(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            timeSec: payload.timeSec,
            intervalSec: payload.intervalSec,
            imageFormat: payload.imageFormat
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.count
        }
      })
    }
  )

  ipcMain.handle('video:defaultCropPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultVideoCropOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:defaultRotatePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultVideoRotateOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:defaultConcatPath', (_e, inputPaths: string[], outputDir?: string) => {
    return defaultVideoConcatOutputPath(inputPaths, outputDir)
  })

  ipcMain.handle('video:defaultWatermarkPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultVideoWatermarkOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:defaultGifPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultVideoGifOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('video:previewFrame', async (_e, inputPath: string, timeSec: number) => {
    return previewVideoFrame(inputPath, timeSec)
  })

  ipcMain.handle(
    'video:cropBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: VideoCropMode
        ratio?: VideoCropRatio
        left?: number
        top?: number
        width?: number
        height?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '裁剪中', async (item, onProgress, signal) => {
        const result = await cropVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            ratio: payload.ratio,
            left: payload.left,
            top: payload.top,
            width: payload.width,
            height: payload.height
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'video:rotateBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        angle: VideoRotateAngle
        flipHorizontal?: boolean
        flipVertical?: boolean
        fixOrientation?: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '旋转中', async (item, onProgress, signal) => {
        const result = await rotateVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            angle: payload.angle,
            flipHorizontal: payload.flipHorizontal,
            flipVertical: payload.flipVertical,
            fixOrientation: payload.fixOrientation
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'video:concat',
    async (
      event,
      payload: {
        inputPaths: string[]
        outputPath: string
      }
    ) => {
      const items = [{ inputPath: payload.inputPaths[0] || '', outputPath: payload.outputPath }]
      return runBatchTask(event, items, '拼接中', async (item, onProgress, signal) => {
        const result = await concatVideos(
          { inputPaths: payload.inputPaths, outputPath: item.outputPath },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'video:watermarkBatch',
    async (
      event,
      payload: {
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
      }
    ) => {
      return runBatchTask(event, payload.items, '加水印中', async (item, onProgress, signal) => {
        const result = await watermarkVideo(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            kind: payload.kind,
            text: payload.text,
            fontSize: payload.fontSize,
            color: payload.color,
            imagePath: payload.imagePath,
            scalePercent: payload.scalePercent,
            position: payload.position,
            opacity: payload.opacity,
            margin: payload.margin
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'video:gifBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        startSec: number
        endSec: number
        fps?: number
        maxEdge?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '导出 GIF 中', async (item, onProgress, signal) => {
        const result = await exportVideoGif(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            startSec: payload.startSec,
            endSec: payload.endSec,
            fps: payload.fps,
            maxEdge: payload.maxEdge
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle('settings:get', () => getUserSettings())
  ipcMain.handle('settings:set', (_e, partial: Partial<UserSettings>) => setUserSettings(partial))
  ipcMain.handle('history:list', () => listTaskHistory())
  ipcMain.handle(
    'history:add',
    (
      _e,
      entry: {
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
      }
    ) => addTaskHistory(entry)
  )
  ipcMain.handle('history:clear', () => {
    clearTaskHistory()
    return true
  })

  ipcMain.handle('image:probe', async (_e, inputPath: string) => {
    return probeImage(inputPath)
  })

  ipcMain.handle(
    'image:defaultConvertPath',
    (_e, inputPath: string, format: ImageFormat, outputDir?: string) => {
      return defaultImageConvertOutputPath(inputPath, format, outputDir)
    }
  )

  ipcMain.handle('image:defaultCompressPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageCompressOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultRotatePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageRotateOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultResizePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageResizeOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultWatermarkPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageWatermarkOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultCropPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageCropOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultLogoWatermarkPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageLogoWatermarkOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('image:defaultStripExifPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageStripExifOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'image:defaultCollagePath',
    (_e, inputPaths: string[], outputDir?: string) => {
      return defaultImageCollageOutputPath(inputPaths, outputDir)
    }
  )

  ipcMain.handle('image:defaultCutoutPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultImageCutoutOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'image:convertBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        format: ImageFormat
      }
    ) => {
      return runBatchTask(event, payload.items, '转换中', async (item, onProgress, signal) => {
        const result = await convertImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            format: payload.format
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:compressBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        maxSizeMB?: number
        quality?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '压缩中', async (item, onProgress, signal) => {
        const result = await compressImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            maxSizeMB: payload.maxSizeMB,
            quality: payload.quality
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeBefore: result.sizeBefore,
          sizeAfter: result.sizeAfter,
          compressed: result.compressed
        }
      })
    }
  )

  ipcMain.handle(
    'image:rotateBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        angle: ImageRotateAngle
        flipHorizontal?: boolean
        flipVertical?: boolean
      }
    ) => {
      return runBatchTask(event, payload.items, '旋转中', async (item, onProgress, signal) => {
        const result = await rotateImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            angle: payload.angle,
            flipHorizontal: payload.flipHorizontal,
            flipVertical: payload.flipVertical
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:resizeBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        scaleMode: ImageScaleMode
        width: number
        height?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '缩放中', async (item, onProgress, signal) => {
        const result = await resizeImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            scaleMode: payload.scaleMode,
            width: payload.width,
            height: payload.height
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:watermarkBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        text: string
        position: WatermarkPosition
        opacity: number
        fontSize: number
        color: string
      }
    ) => {
      return runBatchTask(event, payload.items, '水印中', async (item, onProgress, signal) => {
        const result = await watermarkImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            text: payload.text,
            position: payload.position,
            opacity: payload.opacity,
            fontSize: payload.fontSize,
            color: payload.color
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:cropBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: ImageCropMode
        ratio?: ImageCropRatio
        left?: number
        top?: number
        width?: number
        height?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '裁剪中', async (item, onProgress, signal) => {
        const result = await cropImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            ratio: payload.ratio,
            left: payload.left,
            top: payload.top,
            width: payload.width,
            height: payload.height
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:logoWatermarkBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        logoPath: string
        position: WatermarkPosition
        opacity: number
        scalePercent: number
        margin?: number
      }
    ) => {
      return runBatchTask(event, payload.items, 'Logo水印', async (item, onProgress, signal) => {
        const result = await logoWatermarkImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            logoPath: payload.logoPath,
            position: payload.position,
            opacity: payload.opacity,
            scalePercent: payload.scalePercent,
            margin: payload.margin
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:stripExifBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
      }
    ) => {
      return runBatchTask(event, payload.items, '清EXIF', async (item, onProgress, signal) => {
        const result = await stripImageExif(
          { inputPath: item.inputPath, outputPath: item.outputPath },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeBefore: result.sizeBefore,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:collage',
    async (
      event,
      payload: {
        inputPaths: string[]
        outputPath: string
        layout: ImageCollageLayout
        gap?: number
        background?: string
        columns?: number
        cellMaxEdge?: number
      }
    ) => {
      const items = [{ inputPath: payload.inputPaths[0] || '', outputPath: payload.outputPath }]
      return runBatchTask(event, items, '拼图中', async (item, onProgress, signal) => {
        const result = await collageImages(
          {
            inputPaths: payload.inputPaths,
            outputPath: item.outputPath,
            layout: payload.layout,
            gap: payload.gap,
            background: payload.background,
            columns: payload.columns,
            cellMaxEdge: payload.cellMaxEdge
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle(
    'image:cutoutBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: ImageCutoutMode
        tolerance?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '抠图中', async (item, onProgress, signal) => {
        const result = await cutoutImage(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            tolerance: payload.tolerance
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeAfter: result.sizeAfter
        }
      })
    }
  )

  ipcMain.handle('audio:probe', async (_e, inputPath: string) => {
    return probeAudio(inputPath)
  })

  ipcMain.handle('audio:hasRubberband', () => hasRubberbandFilter())

  ipcMain.handle(
    'audio:defaultConvertPath',
    (_e, inputPath: string, format: AudioFileFormat, outputDir?: string) => {
      return defaultAudioConvertOutputPath(inputPath, format, outputDir)
    }
  )

  ipcMain.handle(
    'audio:defaultCompressPath',
    (_e, inputPath: string, format: AudioFileFormat | undefined, outputDir?: string) => {
      return defaultAudioCompressOutputPath(
        inputPath,
        audioCompressExtForInput(inputPath, format),
        outputDir
      )
    }
  )

  ipcMain.handle('audio:defaultTrimPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultAudioTrimOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'audio:defaultMergePath',
    (_e, inputPaths: string[], format: AudioFileFormat, outputDir?: string) => {
      return defaultAudioMergePathWithFormat(inputPaths, format, outputDir)
    }
  )

  ipcMain.handle('audio:defaultVolumePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultAudioVolumeOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('audio:defaultSpeedPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultAudioSpeedOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('audio:defaultEqPath', (_e, inputPath: string, outputDir?: string) => {
    return defaultAudioEqOutputPath(inputPath, outputDir)
  })

  ipcMain.handle('audio:defaultReplaceTrackPath', (_e, videoPath: string, outputDir?: string) => {
    return defaultAudioReplaceTrackOutputPath(videoPath, outputDir)
  })

  ipcMain.handle(
    'audio:defaultMixPath',
    (_e, inputPaths: string[], format: AudioFileFormat, outputDir?: string) => {
      return defaultAudioMixOutputPath(inputPaths, format, outputDir)
    }
  )

  ipcMain.handle('audio:defaultDenoisePath', (_e, inputPath: string, outputDir?: string) => {
    return defaultAudioDenoiseOutputPath(inputPath, outputDir)
  })

  ipcMain.handle(
    'audio:defaultCoverPath',
    (_e, inputPath: string, mode: AudioCoverMode, outputDir?: string) => {
      return defaultAudioCoverOutputPath(inputPath, mode, outputDir)
    }
  )

  ipcMain.handle(
    'audio:defaultRecordPath',
    (_e, format: AudioFileFormat, outputDir?: string) => {
      return defaultAudioRecordOutputPath(format, outputDir)
    }
  )

  ipcMain.handle(
    'audio:convertBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        format: AudioFileFormat
        bitrateKbps?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '转换中', async (item, onProgress, signal) => {
        const result = await convertAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            format: payload.format,
            bitrateKbps: payload.bitrateKbps
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:compressBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        bitrateKbps?: number
        format?: AudioFileFormat
      }
    ) => {
      return runBatchTask(event, payload.items, '压缩中', async (item, onProgress, signal) => {
        const result = await compressAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            bitrateKbps: payload.bitrateKbps,
            format: payload.format
          },
          onProgress,
          signal
        )
        return {
          outputPath: result.outputPath,
          sizeBefore: result.sizeBefore,
          sizeAfter: result.sizeAfter,
          compressed: true
        }
      })
    }
  )

  ipcMain.handle(
    'audio:trimBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        startSec: number
        endSec: number
        precise?: boolean
        fadeInSec?: number
        fadeOutSec?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '截取中', async (item, onProgress, signal) => {
        const result = await trimAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            startSec: payload.startSec,
            endSec: payload.endSec,
            precise: payload.precise,
            fadeInSec: payload.fadeInSec,
            fadeOutSec: payload.fadeOutSec
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:merge',
    async (
      event,
      payload: {
        inputPaths: string[]
        outputPath: string
        format?: AudioFileFormat
        bitrateKbps?: number
      }
    ) => {
      const items = [{ inputPath: payload.inputPaths[0] || '', outputPath: payload.outputPath }]
      return runBatchTask(event, items, '合并中', async (item, onProgress, signal) => {
        const result = await mergeAudio(
          {
            inputPaths: payload.inputPaths,
            outputPath: item.outputPath,
            format: payload.format,
            bitrateKbps: payload.bitrateKbps
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:volumeBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: AudioVolumeMode
        gainDb?: number
        targetLufs?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '处理中', async (item, onProgress, signal) => {
        const result = await adjustAudioVolume(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            gainDb: payload.gainDb,
            targetLufs: payload.targetLufs
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:speedBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        speed: number
        changePitch?: boolean
        pitchSemitones?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '变速中', async (item, onProgress, signal) => {
        const result = await changeAudioSpeed(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            speed: payload.speed,
            changePitch: payload.changePitch,
            pitchSemitones: payload.pitchSemitones
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:eqBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        preset: AudioEqPreset
        bassDb?: number
        midDb?: number
        trebleDb?: number
      }
    ) => {
      return runBatchTask(event, payload.items, '均衡中', async (item, onProgress, signal) => {
        const result = await equalizeAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            preset: payload.preset,
            bassDb: payload.bassDb,
            midDb: payload.midDb,
            trebleDb: payload.trebleDb
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:replaceTrackBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        audioPath: string
        align: AudioReplaceAlign
      }
    ) => {
      return runBatchTask(event, payload.items, '替换中', async (item, onProgress, signal) => {
        const result = await replaceVideoAudioTrack(
          {
            videoPath: item.inputPath,
            audioPath: payload.audioPath,
            outputPath: item.outputPath,
            align: payload.align
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:mix',
    async (
      event,
      payload: {
        tracks: AudioMixTrack[]
        outputPath: string
        format?: AudioFileFormat
        bitrateKbps?: number
      }
    ) => {
      const items = [
        { inputPath: payload.tracks[0]?.path || '', outputPath: payload.outputPath }
      ]
      return runBatchTask(event, items, '混音中', async (item, onProgress, signal) => {
        const result = await mixAudio(
          {
            tracks: payload.tracks,
            outputPath: item.outputPath,
            format: payload.format,
            bitrateKbps: payload.bitrateKbps
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:denoiseBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        strength: AudioDenoiseStrength
      }
    ) => {
      return runBatchTask(event, payload.items, '降噪中', async (item, onProgress, signal) => {
        const result = await denoiseAudio(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            strength: payload.strength
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:coverBatch',
    async (
      event,
      payload: {
        items: Array<{ inputPath: string; outputPath: string }>
        mode: AudioCoverMode
        coverImagePath?: string
      }
    ) => {
      return runBatchTask(event, payload.items, '处理封面', async (item, onProgress, signal) => {
        const result = await processAudioCover(
          {
            inputPath: item.inputPath,
            outputPath: item.outputPath,
            mode: payload.mode,
            coverImagePath: payload.coverImagePath
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle(
    'audio:writeRecordingTemp',
    (_e, payload: { buffer: ArrayBuffer; ext?: string }) => {
      return writeRecordingTemp(payload.buffer, payload.ext)
    }
  )

  ipcMain.handle(
    'audio:saveRecording',
    async (
      event,
      payload: {
        tempInputPath: string
        outputPath: string
        format: AudioFileFormat
        bitrateKbps?: number
      }
    ) => {
      ensureParentDir(payload.outputPath)
      const items = [{ inputPath: payload.tempInputPath, outputPath: payload.outputPath }]
      return runBatchTask(event, items, '导出录音', async (item, onProgress, signal) => {
        const result = await saveRecordingAsAudio(
          {
            tempInputPath: item.inputPath,
            outputPath: item.outputPath,
            format: payload.format,
            bitrateKbps: payload.bitrateKbps
          },
          onProgress,
          signal
        )
        return { outputPath: result.outputPath, sizeAfter: result.sizeAfter }
      })
    }
  )

  ipcMain.handle('task:cancel', (_e, taskId: string) => {
    const batch = cancelBatchTask(taskId)
    const ai = cancelAiJob(taskId)
    return batch || ai
  })

  registerAiIpc()
  registerWorkflowIpc()

  ipcMain.handle('auth:getSession', () => getSession())
  ipcMain.handle('auth:getConfig', () => getConfig())
  ipcMain.handle('auth:setApiBaseUrl', (_e, url: string) => setApiBaseUrl(url))
  ipcMain.handle('auth:login', (_e, username: string, password: string) =>
    login(username, password)
  )
  ipcMain.handle('auth:logout', () => logout())
  ipcMain.handle('auth:getMe', () => getMe())
  ipcMain.handle('auth:updateProfile', (_e, patch: { displayName?: string }) =>
    updateProfile(patch)
  )
  ipcMain.handle('auth:changePassword', (_e, oldPassword: string, newPassword: string) =>
    changePassword(oldPassword, newPassword)
  )
  ipcMain.handle('auth:uploadAvatar', async (_e) => {
    const { dialog, BrowserWindow } = await import('electron')
    const win = BrowserWindow.getFocusedWindow()
    const opts = {
      title: '选择头像',
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
      properties: ['openFile' as const]
    }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (r.canceled || !r.filePaths[0]) return null
    return uploadAvatar(r.filePaths[0])
  })
}

app.whenReady().then(() => {
  loadPersistedAuth()
  registerMediaProtocolHandler()
  setupApplicationMenu()
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
