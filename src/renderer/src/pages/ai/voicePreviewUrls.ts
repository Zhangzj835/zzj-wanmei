/** Vite 打包内的音色试听 MP3（官方样音或本地预生成） */
const previewModules = import.meta.glob<string>(
  '../../assets/voice-previews/**/*.mp3',
  { eager: true, query: '?url', import: 'default' }
)

function previewKey(providerId: string, voiceId: string): string {
  return `../../assets/voice-previews/${providerId}/${voiceId}.mp3`
}

export function getVoicePreviewUrl(
  providerId: string | null | undefined,
  voiceId: string | null | undefined
): string | null {
  if (!providerId || !voiceId) return null
  const url = previewModules[previewKey(providerId, voiceId)]
  return typeof url === 'string' ? url : null
}

export function hasVoicePreview(
  providerId: string | null | undefined,
  voiceId: string | null | undefined
): boolean {
  return Boolean(getVoicePreviewUrl(providerId, voiceId))
}
