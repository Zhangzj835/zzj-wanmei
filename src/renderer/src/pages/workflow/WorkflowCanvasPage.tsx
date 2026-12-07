import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type OnConnect,
  type ReactFlowInstance,
  type Viewport
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { PageHeader } from '../../components/PageHeader'
import {
  WF_NODE_CATALOG,
  defaultNodeData,
  getNodeCatalogEntry,
  portsCompatible
} from '../../../../shared/workflow-catalog'
import type {
  WfGraph,
  WfNode,
  WfNodeType,
  WfRun,
  WfNodeRunStatus
} from '../../../../shared/workflow-types'
import { WfFlowNode, type WfFlowNodeData } from './WfFlowNode'
import { NodeInspector } from './NodeInspector'
import './workflow.css'

const nodeTypes = { wf: WfFlowNode }

function toFlowNodes(graph: WfGraph, run: WfRun | null): Node[] {
  return graph.nodes.map((n) => {
    const entry = getNodeCatalogEntry(n.type)
    const data = n.data as Record<string, unknown>
    const runStatus = run?.nodeRuns[n.id]?.status as WfNodeRunStatus | undefined
    const summary =
      n.type === 'input.topic'
        ? String(data.topic || '').slice(0, 40)
        : run?.nodeRuns[n.id]?.message || entry?.description
    return {
      id: n.id,
      type: 'wf',
      position: n.position,
      data: {
        nodeType: n.type,
        label: String(data.label || entry?.label || n.type),
        summary,
        runStatus
      } satisfies WfFlowNodeData
    }
  })
}

function toFlowEdges(graph: WfGraph): Edge[] {
  return graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    targetHandle: e.targetHandle
  }))
}

function fromFlow(
  graph: WfGraph,
  nodes: Node[],
  edges: Edge[],
  viewport?: Viewport
): WfGraph {
  const dataById = new Map(graph.nodes.map((n) => [n.id, n]))
  return {
    ...graph,
    viewport: viewport
      ? { x: viewport.x, y: viewport.y, zoom: viewport.zoom }
      : graph.viewport,
    nodes: nodes.map((n) => {
      const prev = dataById.get(n.id)
      const d = n.data as WfFlowNodeData
      return {
        id: n.id,
        type: (prev?.type || d.nodeType) as WfNodeType,
        position: n.position,
        data: prev?.data || defaultNodeData(d.nodeType)
      }
    }),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle || undefined,
      targetHandle: e.targetHandle || undefined
    }))
  }
}

function CanvasInner(): React.JSX.Element {
  const { id } = useParams<{ id: string }>()
  const [graph, setGraph] = useState<WfGraph | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [run, setRun] = useState<WfRun | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)
  const rfRef = useRef<ReactFlowInstance | null>(null)
  const graphRef = useRef<WfGraph | null>(null)

  useEffect(() => {
    graphRef.current = graph
  }, [graph])

  useEffect(() => {
    if (!id) return
    void window.wanmeiAPI.workflowGet(id).then((g) => {
      if (!g) {
        setError('工作流不存在')
        return
      }
      setGraph(g)
      setNodes(toFlowNodes(g, null))
      setEdges(toFlowEdges(g))
      if (g.viewport) {
        queueMicrotask(() => {
          rfRef.current?.setViewport(g.viewport as Viewport)
        })
      }
    })
  }, [id, setNodes, setEdges])

  useEffect(() => {
    return window.wanmeiAPI.onWorkflowRunProgress((r) => {
      if (r.graphId !== id) return
      setRun(r)
      setRunning(r.status === 'running' || r.status === 'waiting_human')
      setGraph((g) => {
        if (!g) return g
        setNodes(toFlowNodes(g, r))
        return g
      })
    })
  }, [id, setNodes])

  const selectedNode: WfNode | null = useMemo(() => {
    if (!graph || !selectedId) return null
    return graph.nodes.find((n) => n.id === selectedId) || null
  }, [graph, selectedId])

  const syncGraphFromFlow = useCallback(() => {
    if (!graphRef.current) return null
    const vp = rfRef.current?.getViewport()
    const next = fromFlow(graphRef.current, nodes, edges, vp)
    setGraph(next)
    graphRef.current = next
    return next
  }, [nodes, edges])

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return
      const g = graphRef.current
      if (!g) return
      const src = g.nodes.find((n) => n.id === connection.source)
      const tgt = g.nodes.find((n) => n.id === connection.target)
      if (!src || !tgt) return
      const sEntry = getNodeCatalogEntry(src.type)
      const tEntry = getNodeCatalogEntry(tgt.type)
      const sPort = sEntry?.outputs.find((p) => p.name === connection.sourceHandle)
      const tPort = tEntry?.inputs.find((p) => p.name === connection.targetHandle)
      if (sPort && tPort && !portsCompatible(sPort.type, tPort.type)) {
        setError(`端口类型不兼容：${sPort.type} → ${tPort.type}`)
        return
      }
      setError('')
      setEdges((eds) => addEdge({ ...connection, id: `e_${connection.source}_${connection.target}_${connection.sourceHandle}_${connection.targetHandle}` }, eds))
    },
    [setEdges]
  )

  function addNode(type: WfNodeType): void {
    if (!graph) return
    const idNew = `${type.replace('.', '_')}_${Math.random().toString(36).slice(2, 8)}`
    const data = defaultNodeData(type)
    const position = {
      x: 120 + graph.nodes.length * 24,
      y: 100 + (graph.nodes.length % 5) * 40
    }
    const wfNode: WfNode = { id: idNew, type, position, data }
    const next: WfGraph = {
      ...graph,
      nodes: [...graph.nodes, wfNode]
    }
    setGraph(next)
    setNodes(toFlowNodes(next, run))
    setSelectedId(idNew)
  }

  function onNodeDataChange(nodeId: string, data: Record<string, unknown>): void {
    if (!graph) return
    const next: WfGraph = {
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, data } : n))
    }
    setGraph(next)
    setNodes(toFlowNodes(next, run))
  }

  function onDeleteNode(nodeId: string): void {
    if (!graph) return
    const next: WfGraph = {
      ...graph,
      nodes: graph.nodes.filter((n) => n.id !== nodeId),
      edges: graph.edges.filter((e) => e.source !== nodeId && e.target !== nodeId)
    }
    setGraph(next)
    setNodes(toFlowNodes(next, run))
    setEdges(toFlowEdges(next))
    setSelectedId(null)
  }

  async function save(): Promise<void> {
    const next = syncGraphFromFlow()
    if (!next) return
    setSaving(true)
    setError('')
    try {
      const name = next.meta.name
      const saved = await window.wanmeiAPI.workflowSave({
        ...next,
        meta: { ...next.meta, name }
      })
      setGraph(saved)
      graphRef.current = saved
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function runWorkflow(): Promise<void> {
    const next = syncGraphFromFlow()
    if (!next) return
    setError('')
    setRunning(true)
    try {
      const validation = await window.wanmeiAPI.workflowValidateGraph(next)
      if (!validation.ok) {
        setError(validation.issues.map((i) => i.message).join('；'))
        setRunning(false)
        return
      }
      await window.wanmeiAPI.workflowSave(next)
      const r = await window.wanmeiAPI.workflowRun({ graphId: next.id, graph: next })
      setRun(r)
      setNodes(toFlowNodes(next, r))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
    }
  }

  async function cancelRun(): Promise<void> {
    if (!run) return
    await window.wanmeiAPI.workflowCancel(run.id)
  }

  async function humanApprove(): Promise<void> {
    if (!run) return
    await window.wanmeiAPI.workflowHumanDecision(run.id, { action: 'approve' })
  }

  async function humanReject(): Promise<void> {
    if (!run) return
    const note = window.prompt('打回原因（可选）') || undefined
    await window.wanmeiAPI.workflowHumanDecision(run.id, { action: 'reject', note })
  }

  const paletteGroups = useMemo(() => {
    const cats = ['input', 'ai', 'parse', 'media', 'qa', 'output'] as const
    const labels: Record<(typeof cats)[number], string> = {
      input: '输入',
      ai: 'AI',
      parse: '解析',
      media: '媒体',
      qa: '校验',
      output: '输出'
    }
    return cats.map((c) => ({
      id: c,
      label: labels[c],
      items: WF_NODE_CATALOG.filter((n) => n.category === c)
    }))
  }, [])

  const waiting = run?.status === 'waiting_human'
  const waitingRules = waiting && run.waitingNodeId ? run.nodeRuns[run.waitingNodeId]?.ruleResults : null

  if (!graph) {
    return (
      <div className="wf-page">
        <PageHeader title="画布" description={error || '加载中…'} />
        <Link className="btn" to="/workflow">
          返回列表
        </Link>
      </div>
    )
  }

  return (
    <div className="wf-page">
      <PageHeader
        title={graph.meta.name}
        description="拖入节点、连线后保存并运行。校验节点支持规则质检与人工闸门。"
      />

      <div className="wf-toolbar">
        <Link className="btn" to="/workflow">
          列表
        </Link>
        <input
          className="wf-toolbar__grow"
          value={graph.meta.name}
          onChange={(e) =>
            setGraph({ ...graph, meta: { ...graph.meta, name: e.target.value } })
          }
        />
        <button type="button" className="btn" disabled={saving} onClick={() => void save()}>
          {saving ? '保存中…' : '保存'}
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={running}
          onClick={() => void runWorkflow()}
        >
          {running ? '运行中…' : '运行'}
        </button>
        {running || run?.status === 'waiting_human' ? (
          <button type="button" className="btn" onClick={() => void cancelRun()}>
            取消
          </button>
        ) : null}
        <span
          className={`wf-toolbar__status${
            waiting ? ' wf-toolbar__status--wait' : error ? ' wf-toolbar__status--err' : ''
          }`}
        >
          {error ||
            (run
              ? `${run.status} · ${run.percent}% · ${run.message || ''}`
              : '未运行')}
        </span>
      </div>

      {waiting ? (
        <div className="wf-review">
          <strong>人工审核</strong>
          <p style={{ margin: '6px 0' }}>规则已通过，请预览产物后决定通过或打回重跑。</p>
          {waitingRules?.length ? (
            <ul className="wf-rules">
              {waitingRules.map((r) => (
                <li key={r.rule} className={r.ok ? 'ok' : 'bad'}>
                  {r.rule}: {r.detail || (r.ok ? '通过' : '失败')}
                </li>
              ))}
            </ul>
          ) : null}
          {run?.nodeRuns[run.waitingNodeId || '']?.outputs?.video ? (
            <p style={{ fontSize: '0.85rem' }}>
              视频：{String(run.nodeRuns[run.waitingNodeId!].outputs!.video)}
              <button
                type="button"
                className="btn"
                style={{ marginLeft: 8 }}
                onClick={() =>
                  void window.wanmeiAPI.showItemInFolder(
                    String(run.nodeRuns[run.waitingNodeId!].outputs!.video)
                  )
                }
              >
                打开位置
              </button>
            </p>
          ) : null}
          <div className="wf-review__actions">
            <button type="button" className="btn btn--primary" onClick={() => void humanApprove()}>
              通过
            </button>
            <button type="button" className="btn" onClick={() => void humanReject()}>
              打回重跑
            </button>
          </div>
        </div>
      ) : null}

      <div className="wf-canvas-shell">
        <aside className="wf-palette">
          {paletteGroups.map((g) => (
            <div key={g.id} className="wf-palette__group">
              <div className="wf-palette__title">{g.label}</div>
              {g.items.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  className="wf-palette__item"
                  onClick={() => addNode(item.type)}
                  title={item.description}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </aside>

        <div className="wf-canvas-main">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            onInit={(inst) => {
              rfRef.current = inst
            }}
            onSelectionChange={({ nodes: sel }) => {
              setSelectedId(sel[0]?.id || null)
            }}
            onNodeDragStop={() => {
              syncGraphFromFlow()
            }}
          >
            <Background gap={18} size={1} color="#cbd5e1" />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>

        <NodeInspector
          node={selectedNode}
          nodeRun={selectedId && run ? run.nodeRuns[selectedId] : null}
          onChange={onNodeDataChange}
          onDelete={onDeleteNode}
        />
      </div>
    </div>
  )
}

export function WorkflowCanvasPage(): React.JSX.Element {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  )
}
