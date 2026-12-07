import { Hono } from 'hono'
import { z } from 'zod'
import { prisma } from '../../db.js'
import { HttpError, jsonError } from '../../lib/errors.js'
import { hashToken, newSessionId, signAccessToken } from '../../lib/jwt.js'
import { verifyPassword } from '../../lib/password.js'
import { requireUser, type AuthVars } from '../../middleware/auth.js'
import { userPublic } from '../../services/user-dto.js'

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
})

export const authRoutes = new Hono<{ Variables: AuthVars }>()

authRoutes.post('/login', async (c) => {
  try {
    const body = loginSchema.parse(await c.req.json())
    const user = await prisma.user.findUnique({ where: { username: body.username.trim() } })
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw new HttpError(401, '用户名或密码错误')
    }
    if (user.status !== 'active') throw new HttpError(403, '账号已停用')

    const sid = newSessionId()
    const accessToken = await signAccessToken({ sub: user.id, role: user.role, sid })
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    await prisma.session.create({
      data: {
        id: sid,
        userId: user.id,
        tokenHash: hashToken(accessToken),
        expiresAt
      }
    })

    const pub = userPublic(user)
    return c.json({
      accessToken,
      token: accessToken,
      userId: pub.userId,
      displayName: pub.displayName,
      avatarUrl: pub.avatarUrl,
      balance: pub.balance,
      role: pub.role
    })
  } catch (err) {
    return jsonError(c, err)
  }
})

authRoutes.post('/logout', requireUser, async (c) => {
  try {
    const sessionId = c.get('sessionId')
    await prisma.session.deleteMany({ where: { id: sessionId } })
    return c.json({ ok: true })
  } catch (err) {
    return jsonError(c, err)
  }
})
