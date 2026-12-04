import type { AiProviderId, AiVoiceOption } from './types'

/** 各厂商系统音色（试听/下拉共用）；通义按模型过滤 */
export const AI_VOICE_OPTIONS: Array<AiVoiceOption & { models?: string[] }> = [
  // OpenAI
  { id: 'alloy', label: 'alloy', providerId: 'openai' },
  { id: 'echo', label: 'echo', providerId: 'openai' },
  { id: 'fable', label: 'fable', providerId: 'openai' },
  { id: 'onyx', label: 'onyx', providerId: 'openai' },
  { id: 'nova', label: 'nova', providerId: 'openai' },
  { id: 'shimmer', label: 'shimmer', providerId: 'openai' },
  // 通义 Qwen3-TTS（multimodal-generation）
  { id: 'Cherry', label: 'Cherry 阳光女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Serena', label: 'Serena 温柔女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Ethan', label: 'Ethan 活力男声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Chelsie', label: 'Chelsie 二次元女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Momo', label: 'Momo 俏皮女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Vivian', label: 'Vivian 自信女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Moon', label: 'Moon 月光男声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Kai', label: 'Kai 舒缓男声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Bella', label: 'Bella 活泼女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Jennifer', label: 'Jennifer 美式女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Ryan', label: 'Ryan 戏剧男声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Sunny', label: 'Sunny 四川女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  { id: 'Kiki', label: 'Kiki 粤语女声', providerId: 'dashscope', models: ['qwen3-tts'] },
  // 通义 CosyVoice（SpeechSynthesizer）
  { id: 'longanyang', label: '龙安阳（CosyVoice）', providerId: 'dashscope', models: ['cosyvoice'] },
  { id: 'longxiaochun', label: '龙小淳（CosyVoice）', providerId: 'dashscope', models: ['cosyvoice'] },
  // SiliconFlow CosyVoice2
  { id: 'alex', label: 'alex 沉稳男声', providerId: 'siliconflow' },
  { id: 'benjamin', label: 'benjamin 低沉男声', providerId: 'siliconflow' },
  { id: 'charles', label: 'charles 磁性男声', providerId: 'siliconflow' },
  { id: 'david', label: 'david 欢快男声', providerId: 'siliconflow' },
  { id: 'anna', label: 'anna 沉稳女声', providerId: 'siliconflow' },
  { id: 'bella', label: 'bella 激情女声', providerId: 'siliconflow' },
  { id: 'claire', label: 'claire 温柔女声', providerId: 'siliconflow' },
  { id: 'diana', label: 'diana 欢快女声', providerId: 'siliconflow' }
]

/** 无官方样音时用于本地预生成试听 MP3 的固定文案 */
export const VOICE_PREVIEW_TEXT = '你好，我是万媒虚拟数字人'

function modelFamily(model?: string): string {
  const m = (model || '').toLowerCase()
  if (m.startsWith('cosyvoice')) return 'cosyvoice'
  if (m.includes('qwen3-tts') || m.includes('qwen-tts')) return 'qwen3-tts'
  return ''
}

export function voicesForProvider(
  providerId: AiProviderId | null | undefined,
  model?: string
): AiVoiceOption[] {
  if (!providerId) return []
  const family = modelFamily(model)
  return AI_VOICE_OPTIONS.filter((v) => {
    if (v.providerId !== providerId) return false
    if (!v.models || !v.models.length) return true
    if (!family) return v.models.includes('qwen3-tts')
    return v.models.includes(family)
  }).map(({ id, label, providerId: pid }) => ({ id, label, providerId: pid }))
}

export function defaultVoiceForProvider(
  providerId: AiProviderId | null | undefined,
  model?: string
): string {
  return voicesForProvider(providerId, model)[0]?.id || 'Cherry'
}
