import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config } from 'dotenv'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
config({ path: resolve(root, '.env') })

const prisma = new PrismaClient()

async function main(): Promise<void> {
  const username = process.env.ADMIN_USERNAME || 'admin'
  const password = process.env.ADMIN_PASSWORD || 'admin123'
  const hash = await bcrypt.hash(password, 10)

  await prisma.user.upsert({
    where: { username },
    update: { role: 'admin', status: 'active', passwordHash: hash },
    create: {
      username,
      passwordHash: hash,
      displayName: '管理员',
      role: 'admin',
      balance: 100_000
    }
  })

  const models = [
    {
      modelId: 'wanmei-chat',
      label: '万媒脚本（DeepSeek）',
      capability: 'chat' as const,
      upstreamProvider: 'deepseek',
      upstreamModel: 'deepseek-chat',
      unitPrice: 2,
      unitType: 'per_1k_tokens' as const,
      sortOrder: 10
    },
    {
      modelId: 'wanmei-chat-openai',
      label: '万媒脚本（OpenAI）',
      capability: 'chat' as const,
      upstreamProvider: 'openai',
      upstreamModel: 'gpt-4o-mini',
      unitPrice: 5,
      unitType: 'per_1k_tokens' as const,
      sortOrder: 11
    },
    {
      modelId: 'wanmei-image',
      label: '万媒图片（SiliconFlow）',
      capability: 'image' as const,
      upstreamProvider: 'siliconflow',
      upstreamModel: 'black-forest-labs/FLUX.1-schnell',
      unitPrice: 20,
      unitType: 'per_image' as const,
      sortOrder: 20
    },
    {
      modelId: 'wanmei-tts',
      label: '万媒配音（OpenAI）',
      capability: 'audio' as const,
      upstreamProvider: 'openai',
      upstreamModel: 'tts-1',
      unitPrice: 10,
      unitType: 'per_request' as const,
      sortOrder: 30
    },
    {
      modelId: 'wanmei-video',
      label: '万媒视频（模拟/可配上游）',
      capability: 'video' as const,
      upstreamProvider: 'openai',
      upstreamModel: 'mock-video',
      unitPrice: 50,
      unitType: 'per_second_video' as const,
      sortOrder: 40
    }
  ]

  for (const m of models) {
    await prisma.aiModel.upsert({
      where: { modelId: m.modelId },
      update: { ...m, enabled: true },
      create: { ...m, enabled: true }
    })
  }

  console.log(`Seed OK: admin=${username} / models=${models.length}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
