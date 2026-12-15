import type { ShellIconName } from '../layouts/shellIcons'

export type ToolModule = 'video' | 'image' | 'audio' | 'copy' | 'workflow'

/** 侧栏分组：生成 / 处理；文案模块可无 section */
export type ToolSection = 'generate' | 'process'

export interface ToolItem {
  to: string
  /** 侧栏短标签 */
  label: string
  /** 总览卡片标题 */
  title: string
  desc: string
  module: ToolModule
  /** 侧栏图标 */
  icon: ShellIconName
  /** 侧栏分组；文案等单列模块可省略 */
  section?: ToolSection
  /** 搜索用补充词 */
  keywords?: string[]
}

export interface ToolSectionGroup {
  id: ToolSection
  label: string
  items: ToolItem[]
}

export const sectionLabels: Record<ToolSection, string> = {
  generate: '生成',
  process: '处理'
}

export const videoTools: ToolItem[] = [
  {
    to: '/ai/video',
    label: '文生 / 图生',
    title: '视频生成',
    desc: '文生 / 图生短视频（可灵、通义万相视频）。',
    module: 'video',
    icon: 'spark',
    section: 'generate',
    keywords: ['文生视频', '可灵', '万相', 'AI', '视频生成']
  },
  {
    to: '/video/resolution',
    label: '改分辨率',
    title: '修改分辨率',
    desc: '批量改分辨率，可限制最大体积并自动二次压缩。',
    module: 'video',
    icon: 'resolution',
    section: 'process',
    keywords: ['分辨率', '缩放', '尺寸', '体积']
  },
  {
    to: '/video/compress',
    label: '视频压缩',
    title: '视频压缩',
    desc: '按目标体积或 CRF 质量批量压缩，支持 GPU 加速。',
    module: 'video',
    icon: 'compress',
    section: 'process',
    keywords: ['压缩', 'CRF', '码率', 'GPU']
  },
  {
    to: '/ai/dewatermark',
    label: '去水印',
    title: '去水印',
    desc: '框选去水印：快速 delogo / 精细 removelogo / 本地 LaMa AI，支持旋转与铅笔描边。',
    module: 'video',
    icon: 'watermark',
    section: 'process',
    keywords: ['去水印', 'delogo', '台标']
  },
  {
    to: '/video/clone',
    label: '克隆视频',
    title: '克隆视频',
    desc: '改写元数据改变 MD5，尽量不重编码。',
    module: 'video',
    icon: 'clone',
    section: 'process',
    keywords: ['克隆', 'MD5', '元数据']
  },
  {
    to: '/video/extract-audio',
    label: '提取音频',
    title: '提取音频',
    desc: '从视频提取音轨，输出 MP3 / M4A / WAV。',
    module: 'video',
    icon: 'extractAudio',
    section: 'process',
    keywords: ['音频', 'MP3', '音轨', '提取']
  },
  {
    to: '/video/remove-audio',
    label: '去音轨',
    title: '去音轨',
    desc: '移除音轨生成无声视频，默认流复制画面。',
    module: 'video',
    icon: 'mute',
    section: 'process',
    keywords: ['静音', '去声', '无声']
  },
  {
    to: '/video/trim',
    label: '截取片段',
    title: '截取片段',
    desc: '按起止时间截取片段，支持快速切或精确裁切。',
    module: 'video',
    icon: 'trim',
    section: 'process',
    keywords: ['裁剪', '剪切', '片段', '时间']
  },
  {
    to: '/video/convert',
    label: '格式转换',
    title: '格式转换',
    desc: '容器互转：MP4 / MOV / MKV / WebM / AVI，支持 M4A→MP4。',
    module: 'video',
    icon: 'convert',
    section: 'process',
    keywords: ['转码', 'MP4', 'M4A', '格式']
  },
  {
    to: '/video/thumbnail',
    label: '截取封面',
    title: '截取封面',
    desc: '截取单张封面，或按间隔导出多帧缩略图。',
    module: 'video',
    icon: 'thumbnail',
    section: 'process',
    keywords: ['封面', '缩略图', '截图', '帧']
  },
  {
    to: '/video/crop',
    label: '画面裁剪',
    title: '画面裁剪',
    desc: '比例居中或自定义区域裁剪，适配 16:9 / 9:16 等。',
    module: 'video',
    icon: 'crop',
    section: 'process',
    keywords: ['裁剪', '比例', 'crop']
  },
  {
    to: '/video/rotate',
    label: '旋转 / 翻转',
    title: '视频旋转 / 翻转',
    desc: '旋转、翻转，并可按元数据摆正竖屏。',
    module: 'video',
    icon: 'rotate',
    section: 'process',
    keywords: ['旋转', '翻转', '竖屏']
  },
  {
    to: '/video/concat',
    label: '多段拼接',
    title: '多段拼接',
    desc: '按顺序拼接多段视频，失败时自动统一转码。',
    module: 'video',
    icon: 'concat',
    section: 'process',
    keywords: ['拼接', '合并', 'concat']
  },
  {
    to: '/video/watermark',
    label: '视频水印',
    title: '视频水印',
    desc: '批量加文字或 Logo 水印：位置、透明度、边距。',
    module: 'video',
    icon: 'watermark',
    section: 'process',
    keywords: ['水印', 'Logo', '贴图']
  },
  {
    to: '/video/gif',
    label: '导出 GIF',
    title: '导出 GIF',
    desc: '按片段导出无声 GIF 短预览，可调帧率与尺寸。',
    module: 'video',
    icon: 'gif',
    section: 'process',
    keywords: ['GIF', '动图', '预览']
  }
]

export const imageTools: ToolItem[] = [
  {
    to: '/ai/image',
    label: '文生图',
    title: '图片生成',
    desc: '文生图，按模型适配尺寸、参考图与特性说明。',
    module: 'image',
    icon: 'spark',
    section: 'generate',
    keywords: ['文生图', '绘图', 'AI图', '图片生成']
  },
  {
    to: '/image/convert',
    label: '格式转换',
    title: '图片格式转换',
    desc: 'JPG / PNG / WebP / BMP / ICO（多尺寸图标）。',
    module: 'image',
    icon: 'convert',
    section: 'process',
    keywords: ['转码', 'ICO', 'WebP', '格式']
  },
  {
    to: '/image/compress',
    label: '图片压缩',
    title: '图片压缩',
    desc: '按质量或目标体积批量压缩。',
    module: 'image',
    icon: 'compress',
    section: 'process',
    keywords: ['压缩', '质量', '体积']
  },
  {
    to: '/image/rotate',
    label: '旋转 / 翻转',
    title: '旋转 / 翻转',
    desc: '旋转、翻转，并按 EXIF 自动摆正。',
    module: 'image',
    icon: 'rotate',
    section: 'process',
    keywords: ['旋转', '翻转', 'EXIF']
  },
  {
    to: '/image/resize',
    label: '改尺寸',
    title: '改尺寸',
    desc: '限制最长边、固定宽度或指定宽高。',
    module: 'image',
    icon: 'resize',
    section: 'process',
    keywords: ['缩放', '尺寸', '宽高']
  },
  {
    to: '/image/crop',
    label: '裁剪',
    title: '裁剪',
    desc: '比例居中裁剪或自定义像素区域。',
    module: 'image',
    icon: 'crop',
    section: 'process',
    keywords: ['裁剪', '比例', '区域']
  },
  {
    to: '/image/watermark',
    label: '文字水印',
    title: '文字水印',
    desc: '批量加水印：位置、透明度、字号、颜色。',
    module: 'image',
    icon: 'watermark',
    section: 'process',
    keywords: ['水印', '文字', '透明度']
  },
  {
    to: '/image/logo-watermark',
    label: 'Logo 水印',
    title: 'Logo 水印',
    desc: '叠加 Logo 贴图：位置、透明度、相对宽度。',
    module: 'image',
    icon: 'image',
    section: 'process',
    keywords: ['水印', 'Logo', '贴图']
  },
  {
    to: '/image/strip-exif',
    label: '清除 EXIF',
    title: '清除 EXIF',
    desc: '去除 GPS / 设备等元数据，保护隐私。',
    module: 'image',
    icon: 'strip',
    section: 'process',
    keywords: ['EXIF', '元数据', '隐私', 'GPS']
  },
  {
    to: '/image/collage',
    label: '拼图',
    title: '拼图',
    desc: '横向、纵向或网格拼接多张图。',
    module: 'image',
    icon: 'collage',
    section: 'process',
    keywords: ['拼图', '拼接', '网格']
  },
  {
    to: '/image/cutout',
    label: '抠图',
    title: '抠图',
    desc: '纯色背景或 AI 去背景，输出透明 PNG。',
    module: 'image',
    icon: 'cutout',
    section: 'process',
    keywords: ['抠图', '去背景', '透明', 'AI']
  }
]

export const audioTools: ToolItem[] = [
  {
    to: '/ai/audio',
    label: '文本转语音',
    title: '音频生成',
    desc: '文本转语音配音，可调音色与语速。',
    module: 'audio',
    icon: 'spark',
    section: 'generate',
    keywords: ['TTS', '配音', '语音合成', 'AI', '音频生成']
  },
  {
    to: '/audio/convert',
    label: '格式转换',
    title: '音频格式转换',
    desc: 'MP3 / M4A / WAV / FLAC / OGG 批量互转。',
    module: 'audio',
    icon: 'convert',
    section: 'process',
    keywords: ['转码', 'MP3', '格式']
  },
  {
    to: '/audio/compress',
    label: '压缩',
    title: '音频压缩',
    desc: '按目标码率压缩，减小体积。',
    module: 'audio',
    icon: 'compress',
    section: 'process',
    keywords: ['压缩', '码率', '体积']
  },
  {
    to: '/audio/trim',
    label: '截取片段',
    title: '音频截取',
    desc: '按起止时间截取，可加淡入淡出。',
    module: 'audio',
    icon: 'trim',
    section: 'process',
    keywords: ['裁剪', '剪切', '片段']
  },
  {
    to: '/audio/merge',
    label: '合并拼接',
    title: '音频合并',
    desc: '按顺序拼接多段音频为一条。',
    module: 'audio',
    icon: 'concat',
    section: 'process',
    keywords: ['拼接', '合并', 'concat']
  },
  {
    to: '/audio/volume',
    label: '音量响度',
    title: '音量 / 响度',
    desc: '增益调节或 loudnorm 响度标准化。',
    module: 'audio',
    icon: 'volume',
    section: 'process',
    keywords: ['音量', '响度', 'loudnorm', '增益']
  },
  {
    to: '/audio/speed',
    label: '变速变调',
    title: '变速变调',
    desc: '改变播放速度，可选变调或保持音高。',
    module: 'audio',
    icon: 'speed',
    section: 'process',
    keywords: ['变速', '变调', '倍速']
  },
  {
    to: '/audio/eq',
    label: '均衡器',
    title: '均衡器',
    desc: '人声 / 低音 / 播客预设，或自定义三段 EQ。',
    module: 'audio',
    icon: 'eq',
    section: 'process',
    keywords: ['EQ', '均衡', '低音', '人声']
  },
  {
    to: '/audio/replace-track',
    label: '替换音轨',
    title: '替换视频音轨',
    desc: '用外部音频替换视频声音，画面尽量流复制。',
    module: 'audio',
    icon: 'replace',
    section: 'process',
    keywords: ['换音', 'BGM', '配音', '音轨']
  },
  {
    to: '/audio/mix',
    label: '多轨混音',
    title: '多轨混音',
    desc: '多段音频按音量与延迟混合为一条。',
    module: 'audio',
    icon: 'mix',
    section: 'process',
    keywords: ['混音', '叠加', 'amix']
  },
  {
    to: '/audio/denoise',
    label: '降噪',
    title: '音频降噪',
    desc: '弱 / 中 / 强预设降噪，改善录音底噪。',
    module: 'audio',
    icon: 'denoise',
    section: 'process',
    keywords: ['降噪', '底噪', '清理']
  },
  {
    to: '/audio/cover',
    label: '专辑封面',
    title: '专辑封面',
    desc: '嵌入、导出或清除音频封面图。',
    module: 'audio',
    icon: 'cover',
    section: 'process',
    keywords: ['封面', 'album', '封面图']
  },
  {
    to: '/audio/record',
    label: '录音',
    title: '录音',
    desc: '麦克风录音并导出为 MP3 / M4A / WAV。',
    module: 'audio',
    icon: 'record',
    section: 'process',
    keywords: ['录音', '麦克风', '录制']
  }
]

export const copyTools: ToolItem[] = [
  {
    to: '/ai/script',
    label: '视频脚本',
    title: '视频脚本',
    desc: '按选题生成大纲、分镜或口播稿，可导出 Markdown。',
    module: 'copy',
    icon: 'script',
    keywords: ['脚本', '分镜', '口播', '文案', 'Chat', 'AI']
  },
  {
    to: '/ai/script/image',
    label: '图片脚本',
    title: '图片脚本',
    desc: '生成出图提示词、配文或系列图文案，可送出图。',
    module: 'copy',
    icon: 'scriptImage',
    keywords: ['图片脚本', '提示词', '配文', '系列图', '文案', 'Chat', 'AI']
  },
  {
    to: '/ai/script/audio',
    label: '音频脚本',
    title: '音频脚本',
    desc: '生成播客大纲、电台稿或 TTS 口播分段，可送配音。',
    module: 'copy',
    icon: 'scriptAudio',
    keywords: ['音频脚本', '播客', '电台', 'TTS', '口播', '文案', 'Chat', 'AI']
  },
  {
    to: '/ai/chat',
    label: '日常对话',
    title: '日常对话',
    desc: '通用多轮 Chat，无固定模板，适合问答与润色。',
    module: 'copy',
    icon: 'chat',
    keywords: ['对话', '聊天', 'Chat', '问答', '润色', 'AI']
  }
]

export const workflowTools: ToolItem[] = [
  {
    to: '/workflow',
    label: '工作流列表',
    title: '画布工作流',
    desc: '节点画布编排文案、出图、图生视频、校验与拼接。',
    module: 'workflow',
    icon: 'list',
    keywords: ['画布', '工作流', '节点', '流水线', '分镜', 'Comfy']
  },
  {
    to: '/workflow/runs',
    label: '运行历史',
    title: '工作流运行历史',
    desc: '查看本地工作流运行记录与状态。',
    module: 'workflow',
    icon: 'history',
    keywords: ['运行', '历史', '任务']
  }
]

export const allTools: ToolItem[] = [
  ...videoTools,
  ...imageTools,
  ...audioTools,
  ...copyTools,
  ...workflowTools
]

export const moduleDefaults: Record<ToolModule, string> = {
  video: '/ai/video',
  image: '/ai/image',
  audio: '/ai/audio',
  copy: '/ai/script',
  workflow: '/workflow'
}

export const moduleLabels: Record<ToolModule, string> = {
  video: '视频',
  image: '图片',
  audio: '音频',
  copy: '文案',
  workflow: '工作流'
}

/** 模块内「生成 / 处理」分组标题，如「视频生成」 */
export function sectionTitle(module: ToolModule, section: ToolSection): string {
  return `${moduleLabels[module]}${sectionLabels[section]}`
}

export function groupToolsBySection(
  tools: ToolItem[],
  module: ToolModule
): ToolSectionGroup[] {
  const order: ToolSection[] = ['generate', 'process']
  const groups: ToolSectionGroup[] = []

  for (const id of order) {
    const items = tools.filter((tool) => tool.section === id)
    if (items.length === 0) continue
    groups.push({
      id,
      // 顶栏已是「视频/图片/音频」，侧栏用短分组名避免「视频生成 > 视频生成」重复
      label: `${moduleLabels[module]}${sectionLabels[id]}`,
      items
    })
  }

  const unsectioned = tools.filter((tool) => !tool.section)
  if (unsectioned.length > 0) {
    groups.push({
      id: 'process',
      label: moduleLabels[module],
      items: unsectioned
    })
  }

  return groups
}

export function getModuleFromPath(pathname: string): 'overview' | ToolModule {
  if (pathname.startsWith('/video') || pathname === '/ai/video' || pathname === '/ai/dewatermark') {
    return 'video'
  }
  if (pathname.startsWith('/image') || pathname === '/ai/image') return 'image'
  if (pathname.startsWith('/audio') || pathname === '/ai/audio') return 'audio'
  if (
    pathname.startsWith('/copy') ||
    pathname === '/ai/script' ||
    pathname.startsWith('/ai/script') ||
    pathname === '/ai/chat' ||
    pathname.startsWith('/ai/chat')
  ) {
    return 'copy'
  }
  if (pathname.startsWith('/workflow')) return 'workflow'
  if (pathname === '/ai' || pathname.startsWith('/ai/')) return 'copy'
  return 'overview'
}

export function matchTools(query: string, tools: ToolItem[] = allTools): ToolItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return tools

  return tools.filter((tool) => {
    const sectionLabel =
      tool.section && tool.module !== 'copy'
        ? sectionTitle(tool.module, tool.section)
        : ''
    const haystack = [
      tool.label,
      tool.title,
      tool.desc,
      moduleLabels[tool.module],
      sectionLabel,
      ...(tool.keywords ?? [])
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}
