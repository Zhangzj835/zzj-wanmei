import { config } from 'dotenv'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
config({ path: resolve(root, '.env') })

function req(name: string, fallback?: string): string {
  const v = process.env[name]?.trim() || fallback
  if (!v) throw new Error(`缺少环境变量 ${name}`)
  return v
}

export const env = {
  databaseUrl: req('DATABASE_URL', 'postgresql://wanmei:wanmei@127.0.0.1:5432/wanmei?schema=public'),
  jwtSecret: req('JWT_SECRET', 'dev-jwt-secret-change-me'),
  port: Number(process.env.PORT || 8787),
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, ''),
  uploadDir: resolve(root, process.env.UPLOAD_DIR || './uploads'),
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  dashscopeApiKey: process.env.DASHSCOPE_API_KEY || '',
  siliconflowApiKey: process.env.SILICONFLOW_API_KEY || '',
  /** 可灵新标准 API Key（Bearer）；兼容旧变量名 KLING_ACCESS_KEY */
  klingApiKey: process.env.KLING_API_KEY || process.env.KLING_ACCESS_KEY || '',
  volcengineApiKey: process.env.VOLCENGINE_API_KEY || ''
}
