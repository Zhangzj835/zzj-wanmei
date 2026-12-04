import { app, BrowserWindow, shell, ipcMain, dialog } from 'electron'
import { basename, join } from 'path'
import { randomUUID } from 'crypto'
import { getConfig, getSession, login, logout, setApiBaseUrl } from './services/auth'
import {
  changeResolution,
  computeTargetSize,
  defaultResolutionOutputPath,
  probeVideo
} from './services/video-resolution'
import { cloneVideo, defaultCloneOutputPath } from './services/video-clone'
import { compressVideo, defaultCompressOutputPath } from './services/video-compress'
import { detectGpuCapabilities } from './services/gpu'
import type {
  BatchItemResult,
  BatchResult,
  CloneOptions,
  CompressOptions,
  ResolutionOptions,
  ScaleMode
} from '../shared/types'

const abortControllers = new Map<string, AbortController>()

const VIDEO_FILTERS = [
  {
    name: '视频',
    extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'flv', 'm4v', 'wmv']
  }
]

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: '万媒',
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
    ): Promise<BatchResult> => {
      const taskId = randomUUID()
      const controller = new AbortController()
      abortControllers.set(taskId, controller)
      const results: BatchItemResult[] = []
      const total = payload.items.length

      try {
        for (let i = 0; i < total; i++) {
          if (controller.signal.aborted) {
            throw new Error('任务已取消')
          }
          const item = payload.items[i]
          event.sender.send('task:progress', {
            taskId,
            percent: Math.round((i / total) * 100),
            status: 'running',
            currentIndex: i + 1,
            total,
            currentFile: basename(item.inputPath),
            message: `处理中 ${i + 1}/${total}`
          })

          try {
            const options: ResolutionOptions = {
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              width: payload.width,
              height: payload.height,
              scaleMode: payload.scaleMode,
              useGpu: payload.useGpu,
              maxSizeMB: payload.maxSizeMB
            }
            const result = await changeResolution(
              options,
              (filePercent) => {
                const overall = ((i + filePercent / 100) / total) * 100
                event.sender.send('task:progress', {
                  taskId,
                  percent: Math.min(99, Math.round(overall)),
                  status: 'running',
                  currentIndex: i + 1,
                  total,
                  currentFile: basename(item.inputPath)
                })
              },
              controller.signal
            )
            results.push({
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              ok: true,
              sizeAfter: result.sizeAfter,
              compressed: result.compressedForSize
            })
          } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.message.includes('取消'))) {
              throw err
            }
            results.push({
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              ok: false,
              error: err instanceof Error ? err.message : String(err)
            })
          }
        }

        const successCount = results.filter((r) => r.ok).length
        event.sender.send('task:progress', {
          taskId,
          percent: 100,
          status: 'done',
          currentIndex: total,
          total
        })
        return {
          taskId,
          results,
          successCount,
          failCount: total - successCount
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const cancelled = message.includes('取消')
        event.sender.send('task:progress', {
          taskId,
          percent: Math.round((results.length / Math.max(total, 1)) * 100),
          status: cancelled ? 'cancelled' : 'error',
          message,
          currentIndex: results.length,
          total
        })
        if (cancelled) {
          return {
            taskId,
            results,
            successCount: results.filter((r) => r.ok).length,
            failCount: total - results.filter((r) => r.ok).length
          }
        }
        throw err
      } finally {
        abortControllers.delete(taskId)
      }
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
    ): Promise<BatchResult> => {
      const taskId = randomUUID()
      const controller = new AbortController()
      abortControllers.set(taskId, controller)
      const results: BatchItemResult[] = []
      const total = payload.items.length

      try {
        for (let i = 0; i < total; i++) {
          if (controller.signal.aborted) {
            throw new Error('任务已取消')
          }
          const item = payload.items[i]
          event.sender.send('task:progress', {
            taskId,
            percent: Math.round((i / total) * 100),
            status: 'running',
            currentIndex: i + 1,
            total,
            currentFile: basename(item.inputPath),
            message: `压缩中 ${i + 1}/${total}`
          })

          try {
            const options: CompressOptions = {
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              maxSizeMB: payload.maxSizeMB,
              crf: payload.crf,
              useGpu: payload.useGpu
            }
            const result = await compressVideo(
              options,
              (filePercent) => {
                const overall = ((i + filePercent / 100) / total) * 100
                event.sender.send('task:progress', {
                  taskId,
                  percent: Math.min(99, Math.round(overall)),
                  status: 'running',
                  currentIndex: i + 1,
                  total,
                  currentFile: basename(item.inputPath)
                })
              },
              controller.signal
            )
            results.push({
              inputPath: item.inputPath,
              outputPath: result.outputPath,
              ok: true,
              sizeBefore: result.sizeBefore,
              sizeAfter: result.sizeAfter,
              compressed: result.compressed
            })
          } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.message.includes('取消'))) {
              throw err
            }
            results.push({
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              ok: false,
              error: err instanceof Error ? err.message : String(err)
            })
          }
        }

        const successCount = results.filter((r) => r.ok).length
        event.sender.send('task:progress', {
          taskId,
          percent: 100,
          status: 'done',
          currentIndex: total,
          total
        })
        return {
          taskId,
          results,
          successCount,
          failCount: total - successCount
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const cancelled = message.includes('取消')
        event.sender.send('task:progress', {
          taskId,
          percent: Math.round((results.length / Math.max(total, 1)) * 100),
          status: cancelled ? 'cancelled' : 'error',
          message,
          currentIndex: results.length,
          total
        })
        if (cancelled) {
          return {
            taskId,
            results,
            successCount: results.filter((r) => r.ok).length,
            failCount: total - results.filter((r) => r.ok).length
          }
        }
        throw err
      } finally {
        abortControllers.delete(taskId)
      }
    }
  )

  ipcMain.handle(
    'video:cloneBatch',
    async (
      event,
      payload: { items: Array<{ inputPath: string; outputPath: string }> }
    ): Promise<BatchResult> => {
      const taskId = randomUUID()
      const controller = new AbortController()
      abortControllers.set(taskId, controller)
      const results: BatchItemResult[] = []
      const total = payload.items.length

      try {
        for (let i = 0; i < total; i++) {
          if (controller.signal.aborted) {
            throw new Error('任务已取消')
          }
          const item = payload.items[i]
          event.sender.send('task:progress', {
            taskId,
            percent: Math.round((i / total) * 100),
            status: 'running',
            currentIndex: i + 1,
            total,
            currentFile: basename(item.inputPath),
            message: `克隆中 ${i + 1}/${total}`
          })

          try {
            const options: CloneOptions = {
              inputPath: item.inputPath,
              outputPath: item.outputPath
            }
            const result = await cloneVideo(
              options,
              (filePercent) => {
                const overall = ((i + filePercent / 100) / total) * 100
                event.sender.send('task:progress', {
                  taskId,
                  percent: Math.min(99, Math.round(overall)),
                  status: 'running',
                  currentIndex: i + 1,
                  total,
                  currentFile: basename(item.inputPath)
                })
              },
              controller.signal
            )
            results.push({
              inputPath: item.inputPath,
              outputPath: result.outputPath,
              ok: true,
              md5Before: result.md5Before,
              md5After: result.md5After
            })
          } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.message.includes('取消'))) {
              throw err
            }
            results.push({
              inputPath: item.inputPath,
              outputPath: item.outputPath,
              ok: false,
              error: err instanceof Error ? err.message : String(err)
            })
          }
        }

        const successCount = results.filter((r) => r.ok).length
        event.sender.send('task:progress', {
          taskId,
          percent: 100,
          status: 'done',
          currentIndex: total,
          total
        })
        return {
          taskId,
          results,
          successCount,
          failCount: total - successCount
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const cancelled = message.includes('取消')
        event.sender.send('task:progress', {
          taskId,
          percent: Math.round((results.length / Math.max(total, 1)) * 100),
          status: cancelled ? 'cancelled' : 'error',
          message,
          currentIndex: results.length,
          total
        })
        if (cancelled) {
          return {
            taskId,
            results,
            successCount: results.filter((r) => r.ok).length,
            failCount: total - results.filter((r) => r.ok).length
          }
        }
        throw err
      } finally {
        abortControllers.delete(taskId)
      }
    }
  )

  ipcMain.handle('task:cancel', (_e, taskId: string) => {
    abortControllers.get(taskId)?.abort()
    return true
  })

  ipcMain.handle('auth:getSession', () => getSession())
  ipcMain.handle('auth:getConfig', () => getConfig())
  ipcMain.handle('auth:setApiBaseUrl', (_e, url: string) => setApiBaseUrl(url))
  ipcMain.handle('auth:login', (_e, username: string, password: string) =>
    login(username, password)
  )
  ipcMain.handle('auth:logout', () => logout())
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
