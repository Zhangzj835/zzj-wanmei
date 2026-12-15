import { describe, expect, it } from 'vitest'
import { validateWorkflowGraph, topologicalLayers } from './graph-validate'
import type { WfGraph } from '../../../shared/workflow-types'

function baseGraph(partial: Partial<WfGraph> = {}): WfGraph {
  return {
    id: 'g1',
    meta: { name: 't', createdAt: 1, updatedAt: 1 },
    nodes: [],
    edges: [],
    ...partial
  }
}

describe('validateWorkflowGraph', () => {
  it('rejects empty graph', () => {
    const r = validateWorkflowGraph(baseGraph())
    expect(r.ok).toBe(false)
    expect(r.issues.some((i) => i.message.includes('至少'))).toBe(true)
  })

  it('rejects cycles', () => {
    const r = validateWorkflowGraph(
      baseGraph({
        nodes: [
          { id: 'a', type: 'input.text', position: { x: 0, y: 0 }, data: { text: 'x' } },
          { id: 'b', type: 'ai.script', position: { x: 0, y: 0 }, data: {} }
        ],
        edges: [
          {
            id: 'e1',
            source: 'a',
            target: 'b',
            sourceHandle: 'text',
            targetHandle: 'topic'
          },
          {
            id: 'e2',
            source: 'b',
            target: 'a',
            sourceHandle: 'markdown',
            targetHandle: 'text'
          }
        ]
      })
    )
    expect(r.ok).toBe(false)
    expect(r.issues.some((i) => i.message.includes('环'))).toBe(true)
  })

  it('rejects incompatible ports', () => {
    const r = validateWorkflowGraph(
      baseGraph({
        nodes: [
          { id: 'a', type: 'input.topic', position: { x: 0, y: 0 }, data: { topic: 't' } },
          { id: 'b', type: 'media.concat', position: { x: 0, y: 0 }, data: {} }
        ],
        edges: [
          {
            id: 'e1',
            source: 'a',
            target: 'b',
            sourceHandle: 'topic',
            targetHandle: 'videos'
          }
        ]
      })
    )
    expect(r.ok).toBe(false)
    expect(r.issues.some((i) => i.message.includes('不兼容'))).toBe(true)
  })

  it('accepts short template-like DAG', () => {
    const r = validateWorkflowGraph(
      baseGraph({
        nodes: [
          { id: 'topic', type: 'input.topic', position: { x: 0, y: 0 }, data: { topic: 'hi' } },
          { id: 'script', type: 'ai.script', position: { x: 0, y: 0 }, data: {} },
          { id: 'split', type: 'parse.shotlist', position: { x: 0, y: 0 }, data: {} }
        ],
        edges: [
          {
            id: 'e1',
            source: 'topic',
            target: 'script',
            sourceHandle: 'topic',
            targetHandle: 'topic'
          },
          {
            id: 'e2',
            source: 'script',
            target: 'split',
            sourceHandle: 'markdown',
            targetHandle: 'markdown'
          }
        ]
      })
    )
    expect(r.ok).toBe(true)
  })
})

describe('topologicalLayers', () => {
  it('orders dependencies', () => {
    const layers = topologicalLayers(
      [
        { id: 'a', type: 'input.topic', position: { x: 0, y: 0 }, data: {} },
        { id: 'b', type: 'ai.script', position: { x: 0, y: 0 }, data: {} },
        { id: 'c', type: 'parse.shotlist', position: { x: 0, y: 0 }, data: {} }
      ],
      [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'b', target: 'c' }
      ]
    )
    expect(layers[0]).toEqual(['a'])
    expect(layers[1]).toEqual(['b'])
    expect(layers[2]).toEqual(['c'])
  })
})
