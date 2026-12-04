export type ToolModule = 'video' | 'image' | 'audio'

export interface ToolItem {
  to: string
  /** 侧栏短标签 */
  label: string
  /** 总览卡片标题 */
  title: string
  desc: string
  module: ToolModule
  /** 搜索用补充词 */
  keywords?: string[]
}

export const videoTools: ToolItem[] = [
  {
    to: '/video/resolution',
    label: '改分辨率',
    title: '修改分辨率',
    desc: '批量改分辨率，可限制最大体积并自动二次压缩。',
    module: 'video',
    keywords: ['分辨率', '缩放', '尺寸', '体积']
  },
  {
    to: '/video/compress',
    label: '视频压缩',
    title: '视频压缩',
    desc: '按目标体积或 CRF 质量批量压缩，支持 GPU 加速。',
    module: 'video',
    keywords: ['压缩', 'CRF', '码率', 'GPU']
  },
  {
    to: '/video/clone',
    label: '克隆视频',
    title: '克隆视频',
    desc: '改写元数据改变 MD5，尽量不重编码。',
    module: 'video',
    keywords: ['克隆', 'MD5', '元数据']
  },
  {
    to: '/video/extract-audio',
    label: '提取音频',
    title: '提取音频',
    desc: '从视频提取音轨，输出 MP3 / M4A / WAV。',
    module: 'video',
    keywords: ['音频', 'MP3', '音轨', '提取']
  },
  {
    to: '/video/remove-audio',
    label: '去音轨',
    title: '去音轨',
    desc: '移除音轨生成无声视频，默认流复制画面。',
    module: 'video',
    keywords: ['静音', '去声', '无声']
  },
  {
    to: '/video/trim',
    label: '截取片段',
    title: '截取片段',
    desc: '按起止时间截取片段，支持快速切或精确裁切。',
    module: 'video',
    keywords: ['裁剪', '剪切', '片段', '时间']
  },
  {
    to: '/video/convert',
    label: '格式转换',
    title: '格式转换',
    desc: '容器互转：MP4 / MOV / MKV / WebM / AVI。',
    module: 'video',
    keywords: ['转码', 'MP4', '格式']
  },
  {
    to: '/video/thumbnail',
    label: '截取封面',
    title: '截取封面',
    desc: '截取单张封面，或按间隔导出多帧缩略图。',
    module: 'video',
    keywords: ['封面', '缩略图', '截图', '帧']
  }
]

export const imageTools: ToolItem[] = [
  {
    to: '/image/convert',
    label: '格式转换',
    title: '图片格式转换',
    desc: 'JPG / PNG / WebP / BMP / ICO（多尺寸图标）。',
    module: 'image',
    keywords: ['转码', 'ICO', 'WebP', '格式']
  },
  {
    to: '/image/compress',
    label: '图片压缩',
    title: '图片压缩',
    desc: '按质量或目标体积批量压缩。',
    module: 'image',
    keywords: ['压缩', '质量', '体积']
  },
  {
    to: '/image/rotate',
    label: '旋转 / 翻转',
    title: '旋转 / 翻转',
    desc: '旋转、翻转，并按 EXIF 自动摆正。',
    module: 'image',
    keywords: ['旋转', '翻转', 'EXIF']
  },
  {
    to: '/image/resize',
    label: '改尺寸',
    title: '改尺寸',
    desc: '限制最长边、固定宽度或指定宽高。',
    module: 'image',
    keywords: ['缩放', '尺寸', '宽高']
  },
  {
    to: '/image/crop',
    label: '裁剪',
    title: '裁剪',
    desc: '比例居中裁剪或自定义像素区域。',
    module: 'image',
    keywords: ['裁剪', '比例', '区域']
  },
  {
    to: '/image/watermark',
    label: '文字水印',
    title: '文字水印',
    desc: '批量加水印：位置、透明度、字号、颜色。',
    module: 'image',
    keywords: ['水印', '文字', '透明度']
  },
  {
    to: '/image/logo-watermark',
    label: 'Logo 水印',
    title: 'Logo 水印',
    desc: '叠加 Logo 贴图：位置、透明度、相对宽度。',
    module: 'image',
    keywords: ['水印', 'Logo', '贴图']
  },
  {
    to: '/image/strip-exif',
    label: '清除 EXIF',
    title: '清除 EXIF',
    desc: '去除 GPS / 设备等元数据，保护隐私。',
    module: 'image',
    keywords: ['EXIF', '元数据', '隐私', 'GPS']
  },
  {
    to: '/image/collage',
    label: '拼图',
    title: '拼图',
    desc: '横向、纵向或网格拼接多张图。',
    module: 'image',
    keywords: ['拼图', '拼接', '网格']
  },
  {
    to: '/image/cutout',
    label: '抠图',
    title: '抠图',
    desc: '纯色背景或 AI 去背景，输出透明 PNG。',
    module: 'image',
    keywords: ['抠图', '去背景', '透明', 'AI']
  }
]

export const audioTools: ToolItem[] = [
  {
    to: '/audio',
    label: '即将推出',
    title: '音频工具',
    desc: '独立音频工具入口已预留。',
    module: 'audio',
    keywords: ['音频', '即将推出']
  }
]

export const allTools: ToolItem[] = [...videoTools, ...imageTools, ...audioTools]

export const moduleDefaults: Record<ToolModule, string> = {
  video: '/video/resolution',
  image: '/image/convert',
  audio: '/audio'
}

export const moduleLabels: Record<ToolModule, string> = {
  video: '视频',
  image: '图片',
  audio: '音频'
}

export function getModuleFromPath(pathname: string): 'overview' | ToolModule {
  if (pathname.startsWith('/video')) return 'video'
  if (pathname.startsWith('/image')) return 'image'
  if (pathname.startsWith('/audio')) return 'audio'
  return 'overview'
}

export function matchTools(query: string, tools: ToolItem[] = allTools): ToolItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return tools

  return tools.filter((tool) => {
    const haystack = [
      tool.label,
      tool.title,
      tool.desc,
      moduleLabels[tool.module],
      ...(tool.keywords ?? [])
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}
