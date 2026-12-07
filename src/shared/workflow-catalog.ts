import type { WfNodeType, WfPortDef, WfPortType } from './workflow-types'

/** 端口兼容：同类型，或单路径可连到复数路径 */
export function portsCompatible(source: WfPortType, target: WfPortType): boolean {
  if (source === target) return true
  if (source === 'imagePath' && target === 'imagePaths') return true
  if (source === 'videoPath' && target === 'videoPaths') return true
  if (source === 'text' && (target === 'markdown' || target === 'text')) return true
  if (source === 'markdown' && (target === 'text' || target === 'markdown')) return true
  return false
}

export interface WfNodeCatalogEntry {
  type: WfNodeType
  label: string
  category: 'input' | 'ai' | 'parse' | 'media' | 'qa' | 'output'
  description: string
  inputs: WfPortDef[]
  outputs: WfPortDef[]
}

export const WF_NODE_CATALOG: WfNodeCatalogEntry[] = [
  {
    type: 'input.topic',
    label: '选题',
    category: 'input',
    description: '输入短视频选题文案',
    inputs: [],
    outputs: [{ name: 'topic', type: 'text', label: '选题' }]
  },
  {
    type: 'input.text',
    label: '文本',
    category: 'input',
    description: '自由文本输入',
    inputs: [],
    outputs: [{ name: 'text', type: 'text', label: '文本' }]
  },
  {
    type: 'input.image',
    label: '图片文件',
    category: 'input',
    description: '选择本地图片',
    inputs: [],
    outputs: [{ name: 'image', type: 'imagePath', label: '图片' }]
  },
  {
    type: 'input.video',
    label: '视频文件',
    category: 'input',
    description: '选择本地视频',
    inputs: [],
    outputs: [{ name: 'video', type: 'videoPath', label: '视频' }]
  },
  {
    type: 'ai.script',
    label: '脚本编写',
    category: 'ai',
    description: '按选题生成大纲/分镜/口播',
    inputs: [{ name: 'topic', type: 'text', label: '选题', required: true }],
    outputs: [{ name: 'markdown', type: 'markdown', label: '脚本' }]
  },
  {
    type: 'parse.shotlist',
    label: '分镜拆分',
    category: 'parse',
    description: '从 Markdown 解析镜头列表',
    inputs: [{ name: 'markdown', type: 'markdown', label: '脚本', required: true }],
    outputs: [{ name: 'shots', type: 'shotlist', label: '分镜' }]
  },
  {
    type: 'ai.image',
    label: '文生图',
    category: 'ai',
    description: '单镜或按分镜批量出图',
    inputs: [
      { name: 'prompt', type: 'text', label: '提示词' },
      { name: 'shots', type: 'shotlist', label: '分镜' },
      { name: 'topic', type: 'text', label: '选题' }
    ],
    outputs: [
      { name: 'image', type: 'imagePath', label: '图片' },
      { name: 'images', type: 'imagePaths', label: '图片列表' }
    ]
  },
  {
    type: 'ai.video',
    label: '视频生成',
    category: 'ai',
    description: '文生或图生短视频（支持批）',
    inputs: [
      { name: 'prompt', type: 'text', label: '提示词' },
      { name: 'image', type: 'imagePath', label: '首帧' },
      { name: 'images', type: 'imagePaths', label: '首帧列表' },
      { name: 'shots', type: 'shotlist', label: '分镜' },
      { name: 'topic', type: 'text', label: '选题' }
    ],
    outputs: [
      { name: 'video', type: 'videoPath', label: '视频' },
      { name: 'videos', type: 'videoPaths', label: '视频列表' }
    ]
  },
  {
    type: 'ai.tts',
    label: '配音 TTS',
    category: 'ai',
    description: '文本转语音',
    inputs: [
      { name: 'text', type: 'text', label: '文本', required: true },
      { name: 'shots', type: 'shotlist', label: '分镜' }
    ],
    outputs: [{ name: 'audio', type: 'audioPath', label: '音频' }]
  },
  {
    type: 'media.concat',
    label: '视频拼接',
    category: 'media',
    description: '按顺序拼接多段视频',
    inputs: [
      { name: 'videos', type: 'videoPaths', label: '视频列表', required: true }
    ],
    outputs: [{ name: 'video', type: 'videoPath', label: '成片' }]
  },
  {
    type: 'qa.validate',
    label: '校验视频',
    category: 'qa',
    description: '规则质检 + 人工闸门',
    inputs: [
      { name: 'video', type: 'videoPath', label: '视频' },
      { name: 'videos', type: 'videoPaths', label: '视频列表' }
    ],
    outputs: [
      { name: 'video', type: 'videoPath', label: '视频' },
      { name: 'videos', type: 'videoPaths', label: '视频列表' }
    ]
  },
  {
    type: 'output.export',
    label: '导出',
    category: 'output',
    description: '复制产物到目标目录',
    inputs: [
      { name: 'video', type: 'videoPath', label: '视频' },
      { name: 'videos', type: 'videoPaths', label: '视频列表' },
      { name: 'image', type: 'imagePath', label: '图片' },
      { name: 'images', type: 'imagePaths', label: '图片列表' },
      { name: 'audio', type: 'audioPath', label: '音频' },
      { name: 'markdown', type: 'markdown', label: '文案' }
    ],
    outputs: [
      { name: 'video', type: 'videoPath', label: '视频' },
      { name: 'path', type: 'text', label: '路径' }
    ]
  }
]

export function getNodeCatalogEntry(type: WfNodeType): WfNodeCatalogEntry | undefined {
  return WF_NODE_CATALOG.find((e) => e.type === type)
}

export function defaultNodeData(type: WfNodeType): Record<string, unknown> {
  switch (type) {
    case 'input.topic':
      return { topic: '', label: '选题' }
    case 'input.text':
      return { text: '', label: '文本' }
    case 'input.image':
      return { imagePath: '', label: '图片' }
    case 'input.video':
      return { videoPath: '', label: '视频' }
    case 'ai.script':
      return {
        label: '脚本编写',
        template: 'shotlist',
        durationSec: 30,
        style: ''
      }
    case 'parse.shotlist':
      return { label: '分镜拆分' }
    case 'ai.image':
      return {
        label: '文生图',
        promptTemplate: '{{shot.visual}}',
        n: 1
      }
    case 'ai.video':
      return {
        label: '视频生成',
        promptTemplate: '{{shot.visual}}',
        inputMode: 'first_frame',
        durationSec: 5,
        aspectRatio: '9:16'
      }
    case 'ai.tts':
      return {
        label: '配音',
        textTemplate: '{{shot.voiceover}}',
        format: 'mp3',
        speed: 1
      }
    case 'media.concat':
      return { label: '拼接' }
    case 'qa.validate':
      return {
        label: '校验',
        requireHumanApproval: true,
        rules: {
          minDurationSec: 1,
          maxDurationSec: 30,
          minWidth: 480,
          requireAudio: false
        }
      }
    case 'output.export':
      return { label: '导出' }
    default:
      return { label: type }
  }
}
