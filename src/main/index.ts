import { app, BrowserWindow, shell, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { setupApplicationMenu } from './menu'
import { getConfig, getSession, login, logout, setApiBaseUrl } from './services/auth'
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
import { cancelBatchTask, runBatchTask } from './services/batch-runner'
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
import type {
  AudioFormat,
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
  WatermarkPosition
} from '../shared/types'

const VIDEO_FILTERS = [
  {
    name: '视频',
    extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'flv', 'm4v', 'wmv']
  }
]

const IMAGE_FILTERS = [
  {
    name: '图片',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tif', 'tiff', 'heic', 'heif']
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

  ipcMain.handle('shell:showItem', async (_e, fullPath: string) => {
    shell.showItemInFolder(fullPath)
  })

  ipcMain.handle('video:probe', async (_e, inputPath: string) => {
    return probeVideo(inputPath)
  })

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

  ipcMain.handle('task:cancel', (_e, taskId: string) => cancelBatchTask(taskId))

  ipcMain.handle('auth:getSession', () => getSession())
  ipcMain.handle('auth:getConfig', () => getConfig())
  ipcMain.handle('auth:setApiBaseUrl', (_e, url: string) => setApiBaseUrl(url))
  ipcMain.handle('auth:login', (_e, username: string, password: string) =>
    login(username, password)
  )
  ipcMain.handle('auth:logout', () => logout())
}

app.whenReady().then(() => {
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
