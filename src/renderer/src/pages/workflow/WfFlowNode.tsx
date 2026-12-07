import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { getNodeCatalogEntry } from '../../../../shared/workflow-catalog'
import type { WfNodeRunStatus, WfNodeType } from '../../../../shared/workflow-types'

export type WfFlowNodeData = {
  nodeType: WfNodeType
  label: string
  summary?: string
  runStatus?: WfNodeRunStatus
  selected?: boolean
}

function WfFlowNodeComponent(props: NodeProps): React.JSX.Element {
  const data = props.data as WfFlowNodeData
  const entry = getNodeCatalogEntry(data.nodeType)
  const status = data.runStatus || 'pending'
  const inputs = entry?.inputs || []
  const outputs = entry?.outputs || []

  return (
    <div className={`wf-node wf-node--${status}`}>
      {inputs.map((p, i) => (
        <Handle
          key={`in-${p.name}`}
          id={p.name}
          type="target"
          position={Position.Left}
          style={{ top: 28 + i * 18 }}
          title={p.label}
        />
      ))}
      <div className="wf-node__head">{data.label || entry?.label || data.nodeType}</div>
      <div className="wf-node__body">
        {data.summary || entry?.description || ''}
        {status !== 'pending' ? (
          <div style={{ marginTop: 4, fontSize: '0.72rem' }}>状态：{status}</div>
        ) : null}
      </div>
      {outputs.map((p, i) => (
        <Handle
          key={`out-${p.name}`}
          id={p.name}
          type="source"
          position={Position.Right}
          style={{ top: 28 + i * 18 }}
          title={p.label}
        />
      ))}
    </div>
  )
}

export const WfFlowNode = memo(WfFlowNodeComponent)
