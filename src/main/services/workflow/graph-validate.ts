import { getNodeCatalogEntry, portsCompatible } from '../../../shared/workflow-catalog'
import type {
  WfEdge,
  WfGraph,
  WfNode,
  WfNodeType,
  WfPortType,
  WfValidateIssue,
  WfValidateResult
} from '../../../shared/workflow-types'

function portTypeOf(
  node: WfNode,
  handle: string | undefined,
  kind: 'inputs' | 'outputs'
): WfPortType | null {
  const entry = getNodeCatalogEntry(node.type)
  if (!entry) return null
  const ports = entry[kind]
  if (!handle) {
    return ports[0]?.type ?? null
  }
  return ports.find((p) => p.name === handle)?.type ?? null
}

function hasCycle(nodes: WfNode[], edges: WfEdge[]): boolean {
  const adj = new Map<string, string[]>()
  for (const n of nodes) adj.set(n.id, [])
  for (const e of edges) {
    if (!adj.has(e.source) || !adj.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
  }
  const visiting = new Set<string>()
  const visited = new Set<string>()

  function dfs(id: string): boolean {
    if (visiting.has(id)) return true
    if (visited.has(id)) return false
    visiting.add(id)
    for (const next of adj.get(id) || []) {
      if (dfs(next)) return true
    }
    visiting.delete(id)
    visited.add(id)
    return false
  }

  for (const n of nodes) {
    if (dfs(n.id)) return true
  }
  return false
}

/** Kahn 拓扑层：每层可并行 */
export function topologicalLayers(nodes: WfNode[], edges: WfEdge[]): string[][] {
  const ids = new Set(nodes.map((n) => n.id))
  const indeg = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const id of Array.from(ids)) {
    indeg.set(id, 0)
    adj.set(id, [])
  }
  for (const e of edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    indeg.set(e.target, (indeg.get(e.target) || 0) + 1)
  }

  let frontier = Array.from(ids).filter((id) => (indeg.get(id) || 0) === 0)
  const layers: string[][] = []
  let seen = 0

  while (frontier.length) {
    layers.push(frontier)
    seen += frontier.length
    const next: string[] = []
    for (const id of frontier) {
      for (const t of adj.get(id) || []) {
        const d = (indeg.get(t) || 0) - 1
        indeg.set(t, d)
        if (d === 0) next.push(t)
      }
    }
    frontier = next
  }

  if (seen !== ids.size) {
    throw new Error('图存在环，无法拓扑排序')
  }
  return layers
}

export function validateWorkflowGraph(graph: WfGraph): WfValidateResult {
  const issues: WfValidateIssue[] = []
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]))

  if (!graph.nodes.length) {
    issues.push({ path: 'nodes', message: '工作流至少需要一个节点' })
  }

  for (const n of graph.nodes) {
    if (!getNodeCatalogEntry(n.type as WfNodeType)) {
      issues.push({ path: `nodes.${n.id}`, message: `未知节点类型：${n.type}` })
    }
  }

  const edgeKeys = new Set<string>()
  for (const e of graph.edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      issues.push({ path: `edges.${e.id}`, message: '连线引用了不存在的节点' })
      continue
    }
    if (e.source === e.target) {
      issues.push({ path: `edges.${e.id}`, message: '不允许自环' })
    }
    const key = `${e.source}:${e.sourceHandle || ''}→${e.target}:${e.targetHandle || ''}`
    if (edgeKeys.has(key)) {
      issues.push({ path: `edges.${e.id}`, message: '重复连线' })
    }
    edgeKeys.add(key)

    const src = nodeMap.get(e.source)!
    const tgt = nodeMap.get(e.target)!
    const st = portTypeOf(src, e.sourceHandle, 'outputs')
    const tt = portTypeOf(tgt, e.targetHandle, 'inputs')
    if (!st || !tt) {
      issues.push({
        path: `edges.${e.id}`,
        message: `端口不存在：${e.sourceHandle || '?'} → ${e.targetHandle || '?'}`
      })
    } else if (!portsCompatible(st, tt)) {
      issues.push({
        path: `edges.${e.id}`,
        message: `类型不兼容：${st} → ${tt}`
      })
    }
  }

  if (hasCycle(graph.nodes, graph.edges)) {
    issues.push({ path: 'edges', message: '工作流存在环，必须是有向无环图' })
  }

  for (const n of graph.nodes) {
    const entry = getNodeCatalogEntry(n.type)
    if (!entry) continue
    for (const inp of entry.inputs.filter((p) => p.required)) {
      const connected = graph.edges.some(
        (e) => e.target === n.id && (e.targetHandle || entry.inputs[0]?.name) === inp.name
      )
      // 部分节点可用 data 内嵌值代替必填入边（input.* / 带默认 data）
      if (n.type.startsWith('input.')) continue
      if (n.type === 'ai.image' || n.type === 'ai.video') {
        // 图/视频：shots 或 prompt/image 任一即可，不强制单端口
        continue
      }
      if (n.type === 'qa.validate') {
        const hasVideo = graph.edges.some(
          (e) =>
            e.target === n.id &&
            (e.targetHandle === 'video' || e.targetHandle === 'videos')
        )
        if (!hasVideo) {
          issues.push({
            path: `nodes.${n.id}`,
            message: '校验节点需要连接 video 或 videos'
          })
        }
        continue
      }
      if (n.type === 'output.export') continue
      if (!connected) {
        issues.push({
          path: `nodes.${n.id}.inputs.${inp.name}`,
          message: `节点「${entry.label}」缺少必填输入：${inp.label}`
        })
      }
    }
  }

  return { ok: issues.length === 0, issues }
}
