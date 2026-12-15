import { randomUUID } from 'crypto'
import { join } from 'path'
import type { IpcMainInvokeEvent } from 'electron'
import type {
  WfEdge,
  WfGraph,
  WfHumanDecision,
  WfNodeRun,
  WfRun
} from '../../../shared/workflow-types'
import { getNodeCatalogEntry } from '../../../shared/workflow-catalog'
import { ensureDir, resolveAiOutputDir } from '../ai/paths'
import { cancelAiJob } from '../ai/ai-job-runner'
import { validateWorkflowGraph, topologicalLayers } from './graph-validate'
import { executeWorkflowNode } from './node-executors'
import { getWorkflowGraph, saveWorkflowRun } from './store'

const runs = new Map<string, WfRun>()
const abortControllers = new Map<string, AbortController>()
const humanWaiters = new Map<
  string,
  { resolve: (d: WfHumanDecision) => void; reject: (e: Error) => void }
>()

function emit(event: IpcMainInvokeEvent | null, run: WfRun): void {
  runs.set(run.id, run)
  saveWorkflowRun(run)
  try {
    event?.sender.send('workflow:runProgress', JSON.parse(JSON.stringify(run)))
  } catch {
    /* sender gone */
  }
}

function collectInputs(
  nodeId: string,
  edges: WfEdge[],
  nodeRuns: Record<string, WfNodeRun>
): Record<string, unknown> {
  const inputs: Record<string, unknown> = {}
  for (const e of edges.filter((x) => x.target === nodeId)) {
    const srcRun = nodeRuns[e.source]
    if (!srcRun?.outputs) continue
    const outName = e.sourceHandle || Object.keys(srcRun.outputs)[0]
    const inName = e.targetHandle || outName
    if (!outName || !inName) continue
    let value = srcRun.outputs[outName]
    if (inName === 'images' && outName === 'image' && typeof value === 'string') value = [value]
    if (inName === 'videos' && outName === 'video' && typeof value === 'string') value = [value]
    if (inName === 'image' && outName === 'images' && Array.isArray(value)) value = value[0]
    if (inName === 'video' && outName === 'videos' && Array.isArray(value)) value = value[0]
    inputs[inName] = value
  }
  return inputs
}

function clearDownstream(
  fromNodeId: string,
  edges: WfEdge[],
  nodeRuns: Record<string, WfNodeRun>
): void {
  const children = new Set<string>()
  const queue = [fromNodeId]
  while (queue.length) {
    const id = queue.shift()!
    for (const e of edges.filter((x) => x.source === id)) {
      if (!children.has(e.target)) {
        children.add(e.target)
        queue.push(e.target)
      }
    }
  }
  for (const id of Array.from(children)) {
    nodeRuns[id] = {
      nodeId: id,
      status: 'pending',
      percent: 0,
      message: '等待重跑'
    }
  }
}

function findDefaultRequeue(validateNodeId: string, edges: WfEdge[]): string {
  const incoming = edges.filter((e) => e.target === validateNodeId)
  return incoming[0]?.source || validateNodeId
}

function updateRunPercent(run: WfRun, allNodeIds: string[]): void {
  if (!allNodeIds.length) {
    run.percent = 0
    return
  }
  let sum = 0
  for (const id of allNodeIds) {
    const nr = run.nodeRuns[id]
    if (!nr) continue
    if (nr.status === 'succeeded' || nr.status === 'skipped') sum += 100
    else if (nr.status === 'running' || nr.status === 'waiting_human') sum += nr.percent
  }
  run.percent = Math.round(sum / allNodeIds.length)
}

export function getActiveWorkflowRun(runId: string): WfRun | null {
  return runs.get(runId) || null
}

export function cancelWorkflowRun(runId: string): boolean {
  const run = runs.get(runId)
  const ctrl = abortControllers.get(runId)
  if (run && (run.status === 'running' || run.status === 'waiting_human')) {
    run.status = 'cancelled'
    run.message = '已取消'
    run.finishedAt = Date.now()
    for (const nr of Object.values(run.nodeRuns)) {
      if (nr.status === 'running' || nr.status === 'waiting_human' || nr.status === 'pending') {
        nr.status = 'cancelled'
        nr.finishedAt = Date.now()
      }
      for (const jid of nr.childJobIds || []) cancelAiJob(jid)
    }
    saveWorkflowRun(run)
  }
  const waiter = humanWaiters.get(runId)
  if (waiter) {
    waiter.reject(new Error('任务已取消'))
    humanWaiters.delete(runId)
  }
  if (ctrl) {
    ctrl.abort()
    return true
  }
  return Boolean(run)
}

export function submitHumanDecision(runId: string, decision: WfHumanDecision): boolean {
  const waiter = humanWaiters.get(runId)
  if (!waiter) return false
  waiter.resolve(decision)
  humanWaiters.delete(runId)
  return true
}

function waitForHuman(runId: string): Promise<WfHumanDecision> {
  return new Promise((resolve, reject) => {
    humanWaiters.set(runId, { resolve, reject })
  })
}

export async function startWorkflowRun(
  event: IpcMainInvokeEvent | null,
  graphInput: WfGraph
): Promise<WfRun> {
  const validation = validateWorkflowGraph(graphInput)
  if (!validation.ok) {
    throw new Error(validation.issues.map((i) => i.message).join('；'))
  }

  const base = resolveAiOutputDir()
  const run: WfRun = {
    id: randomUUID(),
    graphId: graphInput.id,
    graphName: graphInput.meta.name,
    status: 'running',
    percent: 0,
    message: '启动中…',
    nodeRuns: Object.fromEntries(
      graphInput.nodes.map((n) => [
        n.id,
        { nodeId: n.id, status: 'pending' as const, percent: 0 }
      ])
    ),
    startedAt: Date.now(),
    graphSnapshot: JSON.parse(JSON.stringify(graphInput)) as WfGraph,
    outputDir: ''
  }
  run.outputDir = join(base, 'workflow', graphInput.id, run.id)
  ensureDir(run.outputDir)

  const controller = new AbortController()
  abortControllers.set(run.id, controller)
  runs.set(run.id, run)
  emit(event, run)

  try {
    await executeGraphLoop(event, run, controller.signal)
  } catch (err) {
    if (run.status !== 'cancelled' && run.status !== 'succeeded') {
      run.status = 'failed'
      run.error = (err as Error).message
      run.message = run.error
      run.finishedAt = Date.now()
      emit(event, run)
    } else {
      emit(event, run)
    }
  } finally {
    abortControllers.delete(run.id)
  }

  return runs.get(run.id) || run
}

async function executeGraphLoop(
  event: IpcMainInvokeEvent | null,
  run: WfRun,
  signal: AbortSignal
): Promise<void> {
  const graph = run.graphSnapshot
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]))
  const allNodeIds = graph.nodes.map((n) => n.id)

  // 外层循环：支持打回后整图从未成功节点继续
  for (;;) {
    if (signal.aborted) throw new Error('任务已取消')
    const layers = topologicalLayers(graph.nodes, graph.edges)
    let ranSomething = false
    let rejectedRequeue = false

    for (const layer of layers) {
      if (signal.aborted) throw new Error('任务已取消')

      const toRun = layer.filter((id) => {
        const st = run.nodeRuns[id]?.status
        return st !== 'succeeded' && st !== 'skipped'
      })
      if (!toRun.length) continue
      ranSomething = true

      // 同层串行校验人审节点，其余可并行；简化：同层 Promise.all，人审节点通常独占一层
      await Promise.all(
        toRun.map(async (nodeId) => {
          if (signal.aborted) throw new Error('任务已取消')
          if (rejectedRequeue) return
          const node = nodeMap.get(nodeId)
          if (!node) return

          // 另一并行分支可能已失败
          if (run.status === 'failed' || run.status === 'cancelled') return

          const nr: WfNodeRun = {
            nodeId,
            status: 'running',
            percent: 0,
            message: '执行中…',
            startedAt: Date.now(),
            childJobIds: []
          }
          run.nodeRuns[nodeId] = nr
          run.status = 'running'
          run.waitingNodeId = undefined
          run.message = `运行：${getNodeCatalogEntry(node.type)?.label || node.type}`
          updateRunPercent(run, allNodeIds)
          emit(event, run)

          try {
            const inputs = collectInputs(nodeId, graph.edges, run.nodeRuns)
            const result = await executeWorkflowNode(node, {
              event,
              signal,
              outputDir: run.outputDir!,
              inputs,
              update: (partial) => {
                Object.assign(nr, {
                  percent: partial.percent ?? nr.percent,
                  message: partial.message ?? nr.message,
                  childJobIds: partial.childJobIds ?? nr.childJobIds
                })
                updateRunPercent(run, allNodeIds)
                emit(event, run)
              }
            })

            nr.outputs = result.outputs
            nr.ruleResults = result.ruleResults
            nr.percent = 100

            if (result.needHumanApproval) {
              nr.status = 'waiting_human'
              nr.message = '等待人工审核'
              run.status = 'waiting_human'
              run.waitingNodeId = nodeId
              run.message = '规则已通过，等待人工确认'
              emit(event, run)

              const decision = await waitForHuman(run.id)
              if (signal.aborted) throw new Error('任务已取消')

              if (decision.action === 'reject') {
                const requeue = decision.requeueNodeId || findDefaultRequeue(nodeId, graph.edges)
                nr.status = 'failed'
                nr.error = decision.note || '人工打回'
                nr.finishedAt = Date.now()
                clearDownstream(requeue, graph.edges, run.nodeRuns)
                run.nodeRuns[requeue] = {
                  nodeId: requeue,
                  status: 'pending',
                  percent: 0,
                  message: '打回重跑'
                }
                // 校验节点本身也待重跑（其上游重跑后会再到校验）
                if (requeue !== nodeId) {
                  run.nodeRuns[nodeId] = {
                    nodeId,
                    status: 'pending',
                    percent: 0,
                    message: '等待重跑'
                  }
                }
                run.status = 'running'
                run.waitingNodeId = undefined
                run.message = '已打回，准备重跑'
                rejectedRequeue = true
                emit(event, run)
                return
              }

              nr.status = 'succeeded'
              nr.message = '人工已通过'
              nr.finishedAt = Date.now()
              run.status = 'running'
              run.waitingNodeId = undefined
              emit(event, run)
            } else {
              nr.status = 'succeeded'
              nr.finishedAt = Date.now()
              emit(event, run)
            }
          } catch (err) {
            nr.status = 'failed'
            nr.error = (err as Error).message
            nr.message = nr.error
            nr.finishedAt = Date.now()
            run.status = 'failed'
            run.error = nr.error
            run.message = nr.error
            run.finishedAt = Date.now()
            emit(event, run)
            throw err
          }
        })
      )

      if (rejectedRequeue) break
      if (run.status === 'failed' || run.status === 'cancelled') return
    }

    if (rejectedRequeue) continue

    const pending = allNodeIds.some((id) => {
      const st = run.nodeRuns[id]?.status
      return st === 'pending' || st === 'running' || st === 'waiting_human'
    })
    if (!pending) {
      run.status = 'succeeded'
      run.percent = 100
      run.message = '工作流完成'
      run.finishedAt = Date.now()
      emit(event, run)
      return
    }
    if (!ranSomething) {
      throw new Error('工作流无法继续（可能存在未满足依赖的节点）')
    }
  }
}

export async function runWorkflowById(
  event: IpcMainInvokeEvent | null,
  graphId: string,
  graphOverride?: WfGraph
): Promise<WfRun> {
  const graph = graphOverride || getWorkflowGraph(graphId)
  if (!graph) throw new Error('工作流不存在')
  return startWorkflowRun(event, graph)
}
