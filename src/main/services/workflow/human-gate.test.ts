import { describe, expect, it } from 'vitest'
import type { WfEdge, WfNodeRun } from '../../../shared/workflow-types'

/** 与 runner 中 clearDownstream 同逻辑，便于单测 */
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

describe('human gate requeue', () => {
  it('clears validate and concat when requeue from video', () => {
    const edges: WfEdge[] = [
      { id: 'e1', source: 'img', target: 'vid' },
      { id: 'e2', source: 'vid', target: 'val' },
      { id: 'e3', source: 'val', target: 'cat' }
    ]
    const nodeRuns: Record<string, WfNodeRun> = {
      img: { nodeId: 'img', status: 'succeeded', percent: 100 },
      vid: { nodeId: 'vid', status: 'succeeded', percent: 100 },
      val: { nodeId: 'val', status: 'failed', percent: 100, error: '打回' },
      cat: { nodeId: 'cat', status: 'pending', percent: 0 }
    }
    clearDownstream('vid', edges, nodeRuns)
    expect(nodeRuns.val.status).toBe('pending')
    expect(nodeRuns.cat.status).toBe('pending')
    expect(nodeRuns.img.status).toBe('succeeded')
  })
})
