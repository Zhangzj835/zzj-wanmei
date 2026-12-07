import { ipcMain } from 'electron'
import { randomUUID } from 'crypto'
import type { WfGraph, WfHumanDecision, WfStartRunRequest } from '../../../shared/workflow-types'
import { defaultNodeData } from '../../../shared/workflow-catalog'
import { validateWorkflowGraph } from './graph-validate'
import {
  deleteWorkflowGraph,
  getWorkflowGraph,
  getWorkflowRun,
  listWorkflowGraphs,
  listWorkflowRuns,
  saveWorkflowGraph
} from './store'
import { buildTemplateGraph, listWorkflowTemplates } from './templates'
import {
  cancelWorkflowRun,
  getActiveWorkflowRun,
  runWorkflowById,
  submitHumanDecision
} from './runner'

export function registerWorkflowIpc(): void {
  ipcMain.handle('workflow:list', () => listWorkflowGraphs())
  ipcMain.handle('workflow:get', (_e, id: string) => getWorkflowGraph(id))
  ipcMain.handle('workflow:save', (_e, graph: WfGraph) => saveWorkflowGraph(graph))
  ipcMain.handle('workflow:delete', (_e, id: string) => deleteWorkflowGraph(id))
  ipcMain.handle('workflow:listTemplates', () => listWorkflowTemplates())
  ipcMain.handle('workflow:createFromTemplate', (_e, templateId: string) => {
    const graph = buildTemplateGraph(templateId)
    return saveWorkflowGraph(graph)
  })
  ipcMain.handle('workflow:createBlank', (_e, name?: string) => {
    const now = Date.now()
    const graph: WfGraph = {
      id: randomUUID(),
      meta: {
        name: name?.trim() || '未命名工作流',
        createdAt: now,
        updatedAt: now
      },
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 }
    }
    return saveWorkflowGraph(graph)
  })
  ipcMain.handle('workflow:defaultNodeData', (_e, type: string) =>
    defaultNodeData(type as Parameters<typeof defaultNodeData>[0])
  )
  ipcMain.handle('workflow:validateGraph', (_e, graph: WfGraph) => validateWorkflowGraph(graph))
  ipcMain.handle('workflow:run', (event, req: WfStartRunRequest) =>
    runWorkflowById(event, req.graphId, req.graph)
  )
  ipcMain.handle('workflow:cancel', (_e, runId: string) => cancelWorkflowRun(runId))
  ipcMain.handle('workflow:getRun', (_e, runId: string) => {
    return getActiveWorkflowRun(runId) || getWorkflowRun(runId)
  })
  ipcMain.handle('workflow:listRuns', (_e, limit?: number) => listWorkflowRuns(limit))
  ipcMain.handle(
    'workflow:humanDecision',
    (_e, runId: string, decision: WfHumanDecision) => submitHumanDecision(runId, decision)
  )
}
