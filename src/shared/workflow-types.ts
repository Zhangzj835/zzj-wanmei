import type { AiProviderId, AiScriptTemplate } from './types'

/** 端口数据类型 */
export type WfPortType =
  | 'text'
  | 'markdown'
  | 'shotlist'
  | 'imagePath'
  | 'imagePaths'
  | 'videoPath'
  | 'videoPaths'
  | 'audioPath'
  | 'json'

export type WfNodeType =
  | 'input.topic'
  | 'input.text'
  | 'input.image'
  | 'input.video'
  | 'ai.script'
  | 'parse.shotlist'
  | 'ai.image'
  | 'ai.video'
  | 'ai.tts'
  | 'media.concat'
  | 'qa.validate'
  | 'output.export'

export type WfRunStatus =
  | 'idle'
  | 'running'
  | 'waiting_human'
  | 'succeeded'
  | 'failed'
  | 'cancelled'

export type WfNodeRunStatus =
  | 'pending'
  | 'running'
  | 'waiting_human'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'skipped'

export interface WfShot {
  index: number
  title?: string
  visual: string
  voiceover?: string
  durationSec?: number
}

export interface WfValidateRules {
  minDurationSec?: number
  maxDurationSec?: number
  minWidth?: number
  minHeight?: number
  requireAudio?: boolean
  /** 0–1；可选黑帧占比上限 */
  maxBlackRatio?: number
}

export interface WfNodeDataBase {
  label?: string
  /** 失败时跳过该项（批处理）而非整图失败 */
  skipOnItemFailure?: boolean
}

export interface WfInputTopicData extends WfNodeDataBase {
  topic?: string
}

export interface WfInputTextData extends WfNodeDataBase {
  text?: string
}

export interface WfInputImageData extends WfNodeDataBase {
  imagePath?: string
}

export interface WfInputVideoData extends WfNodeDataBase {
  videoPath?: string
}

export interface WfScriptNodeData extends WfNodeDataBase {
  providerId?: AiProviderId
  model?: string
  template?: AiScriptTemplate
  durationSec?: number
  style?: string
  extra?: string
}

export interface WfShotlistParseData extends WfNodeDataBase {
  /** 解析后可手改，运行前以 data 覆盖 */
  shots?: WfShot[]
}

export interface WfImageNodeData extends WfNodeDataBase {
  providerId?: AiProviderId
  model?: string
  /** 支持 {{shot.visual}} / {{input.text}} / {{topic}} */
  promptTemplate?: string
  negativePrompt?: string
  size?: string
  n?: number
}

export interface WfVideoNodeData extends WfNodeDataBase {
  providerId?: AiProviderId
  model?: string
  promptTemplate?: string
  durationSec?: number
  aspectRatio?: string
  resolution?: string
  mode?: string
  /** text | first_frame */
  inputMode?: 'text' | 'first_frame'
}

export interface WfTtsNodeData extends WfNodeDataBase {
  providerId?: AiProviderId
  model?: string
  voice?: string
  speed?: number
  format?: 'mp3' | 'wav'
  textTemplate?: string
}

export interface WfConcatNodeData extends WfNodeDataBase {
  /** 预留 */
}

export interface WfValidateNodeData extends WfNodeDataBase {
  rules?: WfValidateRules
  /** 规则通过后是否仍等人审；默认 true */
  requireHumanApproval?: boolean
}

export interface WfExportNodeData extends WfNodeDataBase {
  /** 导出目标目录；空则用默认输出 */
  targetDir?: string
}

export type WfNodeData =
  | WfInputTopicData
  | WfInputTextData
  | WfInputImageData
  | WfInputVideoData
  | WfScriptNodeData
  | WfShotlistParseData
  | WfImageNodeData
  | WfVideoNodeData
  | WfTtsNodeData
  | WfConcatNodeData
  | WfValidateNodeData
  | WfExportNodeData

export interface WfNode {
  id: string
  type: WfNodeType
  position: { x: number; y: number }
  data: WfNodeData
}

export interface WfEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
}

export interface WfViewport {
  x: number
  y: number
  zoom: number
}

export interface WfGraphMeta {
  name: string
  description?: string
  createdAt: number
  updatedAt: number
  templateId?: string
}

export interface WfGraph {
  id: string
  meta: WfGraphMeta
  nodes: WfNode[]
  edges: WfEdge[]
  viewport?: WfViewport
}

export interface WfGraphSummary {
  id: string
  name: string
  description?: string
  updatedAt: number
  templateId?: string
  nodeCount: number
}

export interface WfTemplateInfo {
  id: string
  name: string
  description: string
}

export interface WfPortDef {
  name: string
  type: WfPortType
  label: string
  /** 入边是否必填 */
  required?: boolean
}

export interface WfValidateIssue {
  path: string
  message: string
}

export interface WfValidateResult {
  ok: boolean
  issues: WfValidateIssue[]
}

export interface WfNodeRun {
  nodeId: string
  status: WfNodeRunStatus
  percent: number
  message?: string
  error?: string
  /** 端口名 → 输出值 */
  outputs?: Record<string, unknown>
  childJobIds?: string[]
  startedAt?: number
  finishedAt?: number
  /** 规则校验明细 */
  ruleResults?: Array<{ rule: string; ok: boolean; detail?: string }>
}

export interface WfRun {
  id: string
  graphId: string
  graphName: string
  status: WfRunStatus
  percent: number
  message?: string
  error?: string
  outputDir?: string
  nodeRuns: Record<string, WfNodeRun>
  /** 等人审时暂停在哪个节点 */
  waitingNodeId?: string
  startedAt: number
  finishedAt?: number
  /** 运行时图快照（含当时参数） */
  graphSnapshot: WfGraph
}

export interface WfRunSummary {
  id: string
  graphId: string
  graphName: string
  status: WfRunStatus
  percent: number
  startedAt: number
  finishedAt?: number
}

export type WfHumanDecision =
  | { action: 'approve' }
  | { action: 'reject'; requeueNodeId?: string; note?: string }

export interface WfStartRunRequest {
  graphId: string
  /** 可选覆盖图（未保存编辑）；缺省读盘 */
  graph?: WfGraph
}
