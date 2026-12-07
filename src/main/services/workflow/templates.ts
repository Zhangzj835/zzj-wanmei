import { randomUUID } from 'crypto'
import type { WfGraph, WfTemplateInfo } from '../../../shared/workflow-types'
import { defaultNodeData } from '../../../shared/workflow-catalog'

export const WORKFLOW_TEMPLATES: WfTemplateInfo[] = [
  {
    id: 'short-video-pipeline',
    name: '短视频一条龙',
    description: '选题 → 分镜脚本 → 拆分 → 文生图 → 图生视频 → 校验 → 拼接 → 导出'
  }
]

function nid(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`
}

export function buildTemplateGraph(templateId: string): WfGraph {
  if (templateId !== 'short-video-pipeline') {
    throw new Error(`未知模板：${templateId}`)
  }

  const topic = nid('topic')
  const script = nid('script')
  const split = nid('split')
  const image = nid('image')
  const video = nid('video')
  const validate = nid('validate')
  const concat = nid('concat')
  const exp = nid('export')
  const now = Date.now()

  return {
    id: randomUUID(),
    meta: {
      name: '短视频一条龙',
      description: WORKFLOW_TEMPLATES[0].description,
      createdAt: now,
      updatedAt: now,
      templateId
    },
    viewport: { x: 0, y: 0, zoom: 0.85 },
    nodes: [
      {
        id: topic,
        type: 'input.topic',
        position: { x: 40, y: 180 },
        data: { ...defaultNodeData('input.topic'), topic: '30 秒介绍一款便携咖啡机' }
      },
      {
        id: script,
        type: 'ai.script',
        position: { x: 280, y: 160 },
        data: {
          ...defaultNodeData('ai.script'),
          template: 'shotlist',
          durationSec: 30
        }
      },
      {
        id: split,
        type: 'parse.shotlist',
        position: { x: 520, y: 160 },
        data: { ...defaultNodeData('parse.shotlist') }
      },
      {
        id: image,
        type: 'ai.image',
        position: { x: 760, y: 140 },
        data: {
          ...defaultNodeData('ai.image'),
          promptTemplate: '{{shot.visual}}，电影感，高清'
        }
      },
      {
        id: video,
        type: 'ai.video',
        position: { x: 1000, y: 140 },
        data: {
          ...defaultNodeData('ai.video'),
          inputMode: 'first_frame',
          promptTemplate: '{{shot.visual}}',
          durationSec: 5,
          aspectRatio: '9:16'
        }
      },
      {
        id: validate,
        type: 'qa.validate',
        position: { x: 1240, y: 140 },
        data: { ...defaultNodeData('qa.validate') }
      },
      {
        id: concat,
        type: 'media.concat',
        position: { x: 1480, y: 160 },
        data: { ...defaultNodeData('media.concat') }
      },
      {
        id: exp,
        type: 'output.export',
        position: { x: 1720, y: 160 },
        data: { ...defaultNodeData('output.export') }
      }
    ],
    edges: [
      {
        id: `e_${topic}_${script}`,
        source: topic,
        target: script,
        sourceHandle: 'topic',
        targetHandle: 'topic'
      },
      {
        id: `e_${script}_${split}`,
        source: script,
        target: split,
        sourceHandle: 'markdown',
        targetHandle: 'markdown'
      },
      {
        id: `e_${split}_${image}`,
        source: split,
        target: image,
        sourceHandle: 'shots',
        targetHandle: 'shots'
      },
      {
        id: `e_${image}_${video}`,
        source: image,
        target: video,
        sourceHandle: 'images',
        targetHandle: 'images'
      },
      {
        id: `e_${split}_${video}_shots`,
        source: split,
        target: video,
        sourceHandle: 'shots',
        targetHandle: 'shots'
      },
      {
        id: `e_${video}_${validate}`,
        source: video,
        target: validate,
        sourceHandle: 'videos',
        targetHandle: 'videos'
      },
      {
        id: `e_${validate}_${concat}`,
        source: validate,
        target: concat,
        sourceHandle: 'videos',
        targetHandle: 'videos'
      },
      {
        id: `e_${concat}_${exp}`,
        source: concat,
        target: exp,
        sourceHandle: 'video',
        targetHandle: 'video'
      }
    ]
  }
}

export function listWorkflowTemplates(): WfTemplateInfo[] {
  return [...WORKFLOW_TEMPLATES]
}
