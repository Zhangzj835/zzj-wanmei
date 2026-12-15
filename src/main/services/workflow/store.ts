import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type {
  WfGraph,
  WfGraphSummary,
  WfRun,
  WfRunSummary
} from '../../../shared/workflow-types'

function workflowsDir(): string {
  const dir = join(app.getPath('userData'), 'workflows')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function runsDir(): string {
  const dir = join(app.getPath('userData'), 'workflow-runs')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function graphPath(id: string): string {
  return join(workflowsDir(), `${id}.json`)
}

function runPath(id: string): string {
  return join(runsDir(), `${id}.json`)
}

export function listWorkflowGraphs(): WfGraphSummary[] {
  const dir = workflowsDir()
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
  const list: WfGraphSummary[] = []
  for (const file of files) {
    try {
      const g = JSON.parse(readFileSync(join(dir, file), 'utf8')) as WfGraph
      if (!g?.id || !g.meta?.name) continue
      list.push({
        id: g.id,
        name: g.meta.name,
        description: g.meta.description,
        updatedAt: g.meta.updatedAt,
        templateId: g.meta.templateId,
        nodeCount: g.nodes?.length ?? 0
      })
    } catch {
      /* skip corrupt */
    }
  }
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

export function getWorkflowGraph(id: string): WfGraph | null {
  const path = graphPath(id)
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as WfGraph
  } catch {
    return null
  }
}

export function saveWorkflowGraph(graph: WfGraph): WfGraph {
  const now = Date.now()
  const next: WfGraph = {
    ...graph,
    meta: {
      ...graph.meta,
      updatedAt: now,
      createdAt: graph.meta.createdAt || now
    }
  }
  writeFileSync(graphPath(next.id), JSON.stringify(next, null, 2), 'utf8')
  return next
}

export function deleteWorkflowGraph(id: string): boolean {
  const path = graphPath(id)
  if (!existsSync(path)) return false
  unlinkSync(path)
  return true
}

export function saveWorkflowRun(run: WfRun): WfRun {
  writeFileSync(runPath(run.id), JSON.stringify(run, null, 2), 'utf8')
  return run
}

export function getWorkflowRun(id: string): WfRun | null {
  const path = runPath(id)
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as WfRun
  } catch {
    return null
  }
}

export function listWorkflowRuns(limit = 50): WfRunSummary[] {
  const dir = runsDir()
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
  const list: WfRunSummary[] = []
  for (const file of files) {
    try {
      const r = JSON.parse(readFileSync(join(dir, file), 'utf8')) as WfRun
      if (!r?.id) continue
      list.push({
        id: r.id,
        graphId: r.graphId,
        graphName: r.graphName,
        status: r.status,
        percent: r.percent,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt
      })
    } catch {
      /* skip */
    }
  }
  return list.sort((a, b) => b.startedAt - a.startedAt).slice(0, limit)
}
