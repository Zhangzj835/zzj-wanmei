import { BrowserWindow, ipcMain } from 'electron'
import type {
  AiAudioGenerateRequest,
  AiConversationCreateRequest,
  AiConversationModule,
  AiConversationTurnRequest,
  AiDewatermarkRequest,
  AiImageGenerateRequest,
  AiProviderId,
  AiScriptGenerateRequest,
  AiTranslatePromptRequest,
  AiVideoGenerateRequest
} from '../../../shared/types'
import {
  clearProviderApiKey,
  getProviderKeyHint,
  hasProviderApiKey,
  setProviderApiKey
} from './credential-store'
import { listProviderStatuses, pingProvider } from './ai-router'
import { cancelAiJob, getAiJob, listAiJobs } from './ai-job-runner'
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation
} from './conversation-store'
import { sendConversationTurn } from './conversation-turn'
import { listModelsForCapability } from './providers'
import { generateScript } from './script'
import { generateImages } from './generate-image'
import { translatePromptToEnglish } from './translate-prompt'
import { generateAudio } from './generate-audio'
import { generateVideo } from './generate-video'
import { defaultDewatermarkOutputPath, removeWatermark } from './dewatermark'
import { downloadLamaModel, getLamaModelStatus } from './lama-model'
import {
  downloadLocalImageModel,
  getLocalImageCatalogStatus,
  type LocalImageModelId
} from './local-image-model'

export function registerAiIpc(): void {
  ipcMain.handle('ai:listProviders', () => listProviderStatuses())
  ipcMain.handle('ai:listModels', (_e, capability) => listModelsForCapability(capability))
  ipcMain.handle('ai:setApiKey', (_e, providerId: AiProviderId, apiKey: string) => {
    setProviderApiKey(providerId, apiKey)
    return {
      id: providerId,
      configured: hasProviderApiKey(providerId),
      keyHint: getProviderKeyHint(providerId)
    }
  })
  ipcMain.handle('ai:clearApiKey', (_e, providerId: AiProviderId) => {
    clearProviderApiKey(providerId)
    return { id: providerId, configured: false }
  })
  ipcMain.handle('ai:ping', (_e, providerId: AiProviderId) => pingProvider(providerId))
  ipcMain.handle('ai:getJob', (_e, jobId: string) => getAiJob(jobId))
  ipcMain.handle('ai:listJobs', () => listAiJobs())
  ipcMain.handle('ai:cancelJob', (_e, jobId: string) => cancelAiJob(jobId))

  ipcMain.handle('ai:listConversations', (_e, module?: AiConversationModule) =>
    listConversations(module)
  )
  ipcMain.handle('ai:getConversation', (_e, id: string) => getConversation(id))
  ipcMain.handle('ai:createConversation', (_e, req: AiConversationCreateRequest) =>
    createConversation(req)
  )
  ipcMain.handle('ai:renameConversation', (_e, id: string, title: string) =>
    renameConversation(id, title)
  )
  ipcMain.handle('ai:deleteConversation', (_e, id: string) => deleteConversation(id))
  ipcMain.handle('ai:sendConversationTurn', (event, req: AiConversationTurnRequest) =>
    sendConversationTurn(event, req)
  )

  ipcMain.handle('ai:generateScript', (event, req: AiScriptGenerateRequest) =>
    generateScript(event, req, true)
  )
  ipcMain.handle('ai:generateImages', (event, req: AiImageGenerateRequest) =>
    generateImages(event, req)
  )
  ipcMain.handle('ai:translatePrompt', (_e, req: AiTranslatePromptRequest) =>
    translatePromptToEnglish(req)
  )
  ipcMain.handle('ai:generateAudio', (event, req: AiAudioGenerateRequest) =>
    generateAudio(event, req)
  )
  ipcMain.handle('ai:generateVideo', (event, req: AiVideoGenerateRequest) =>
    generateVideo(event, req)
  )
  ipcMain.handle('ai:defaultDewatermarkPath', (_e, inputPath: string, outputDir?: string) =>
    defaultDewatermarkOutputPath(inputPath, outputDir)
  )
  ipcMain.handle('ai:removeWatermark', (event, req: AiDewatermarkRequest) =>
    removeWatermark(event, req)
  )
  ipcMain.handle('ai:lamaModelStatus', () => getLamaModelStatus())
  ipcMain.handle('ai:downloadLamaModel', async (event, force?: boolean) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    try {
      return await downloadLamaModel(
        (percent, message) => {
          win?.webContents.send('ai:lamaModelDownloadProgress', { percent, message })
        },
        undefined,
        { force: Boolean(force) }
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(message)
    }
  })

  ipcMain.handle('ai:localImageModelStatus', () => getLocalImageCatalogStatus())
  ipcMain.handle(
    'ai:downloadLocalImageModel',
    async (event, modelId: LocalImageModelId, force?: boolean) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      try {
        return await downloadLocalImageModel(
          modelId,
          (percent, message) => {
            win?.webContents.send('ai:localImageModelDownloadProgress', {
              modelId,
              percent,
              message
            })
          },
          undefined,
          { force: Boolean(force) }
        )
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        throw new Error(message)
      }
    }
  )
}
