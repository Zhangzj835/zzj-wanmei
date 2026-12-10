import { ipcMain } from 'electron'
import type {
  AiAudioGenerateRequest,
  AiConversationCreateRequest,
  AiConversationModule,
  AiConversationTurnRequest,
  AiDewatermarkRequest,
  AiImageGenerateRequest,
  AiProviderId,
  AiScriptGenerateRequest,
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
import { generateAudio } from './generate-audio'
import { generateVideo } from './generate-video'
import { defaultDewatermarkOutputPath, removeWatermark } from './dewatermark'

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
}
