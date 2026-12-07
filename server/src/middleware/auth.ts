import { createMiddleware } from 'hono/factory'
import type { User } from '@prisma/client'
import { prisma } from '../db.js'
import { HttpError } from '../lib/errors.js'
import { hashToken, verifyAccessToken } from '../lib/jwt.js'

export type AuthVars = {
  user: User
  token: string
  sessionId: string
}

function bearer(c: { req: { header: (n: string) => string | undefined } }): string | null {
  const h = c.req.header('Authorization') || ''
  const m = /^Bearer\s+(.+)$/i.exec(h)
  return m?.[1]?.trim() || null
}

async function loadUser(token: string): Promise<{ user: User; sessionId: string }> {
  let payload
  try {
    payload = await verifyAccessToken(token)
  } catch {
    throw new HttpError(401, '登录已过期')
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  })
  if (!session || session.expiresAt < new Date() || session.id !== payload.sid) {
    throw new HttpError(401, '登录已失效')
  }
  if (session.user.status !== 'active') {
    throw new HttpError(403, '账号已停用')
  }
  return { user: session.user, sessionId: session.id }
}

export const requireUser = createMiddleware<{ Variables: AuthVars }>(async (c, next) => {
  const token = bearer(c)
  if (!token) throw new HttpError(401, '未登录')
  const { user, sessionId } = await loadUser(token)
  c.set('user', user)
  c.set('token', token)
  c.set('sessionId', sessionId)
  await next()
})

export const requireAdmin = createMiddleware<{ Variables: AuthVars }>(async (c, next) => {
  const token = bearer(c)
  if (!token) throw new HttpError(401, '未登录')
  const { user, sessionId } = await loadUser(token)
  if (user.role !== 'admin') throw new HttpError(403, '需要管理员权限')
  c.set('user', user)
  c.set('token', token)
  c.set('sessionId', sessionId)
  await next()
})
