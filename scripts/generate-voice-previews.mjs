/**
 * 为无官方试听样音的音色生成预置 MP3。
 * 文案：你好，我是万媒虚拟数字人
 *
 * 用法（按需设置 Key）：
 *   set SILICONFLOW_API_KEY=sk-...
 *   node scripts/generate-voice-previews.mjs
 */
import { mkdirSync, writeFileSync, existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outRoot = join(__dirname, '../src/renderer/src/assets/voice-previews')
const TEXT = '你好，我是万媒虚拟数字人'

const siliconVoices = ['alex', 'benjamin', 'charles', 'david', 'anna', 'bella', 'claire', 'diana']
const model = 'FunAudioLLM/CosyVoice2-0.5B'

async function generateSiliconflow(voice) {
  const key = process.env.SILICONFLOW_API_KEY || process.env.SF_API_KEY
  if (!key) throw new Error('缺少 SILICONFLOW_API_KEY')
  const voiceId = `${model}:${voice}`
  const res = await fetch('https://api.siliconflow.cn/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      input: TEXT,
      voice: voiceId,
      response_format: 'mp3'
    })
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`${voice}: HTTP ${res.status} ${body.slice(0, 300)}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  const dir = join(outRoot, 'siliconflow')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, `${voice}.mp3`)
  writeFileSync(path, buf)
  console.log('ok', path, buf.length)
}

async function main() {
  const missing = siliconVoices.filter((v) => !existsSync(join(outRoot, 'siliconflow', `${v}.mp3`)))
  if (!missing.length) {
    console.log('siliconflow 预置已齐全')
    return
  }
  console.log('生成 siliconflow:', missing.join(', '))
  for (const voice of missing) {
    await generateSiliconflow(voice)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
