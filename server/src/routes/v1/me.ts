import { mkdir, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { prisma } from '../../db.js'
import { env } from '../../env.js'
import { HttpError, jsonError } from '../../lib/errors.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import { requireUser, type AuthVars } from '../../middleware/auth.js'
import { userPublic } from '../../services/user-dto.js'

const patchSchema = z.object({
  displayName: z.string().min(1).max(64).optional()
})

const passwordSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: z.string().min(6).max(128)
})

export const meRoutes = new Hono<{ Variables: AuthVars }>()

meRoutes.use('*', requireUser)

meRoutes.get('/', async (c) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: c.get('user').id } })
    return c.json(userPublic(user))
  } catch (err) {
    return jsonError(c, err)
  }
})

meRoutes.patch('/', async (c) => {
  try {
    const body = patchSchema.parse(await c.req.json())
    if (!body.displayName) throw new HttpError(400, '无更新字段')
    const user = await prisma.user.update({
      where: { id: c.get('user').id },
      data: { displayName: body.displayName.trim() }
    })
    return c.json(userPublic(user))
  } catch (err) {
    return jsonError(c, err)
  }
})

meRoutes.post('/password', async (c) => {
  try {
    const body = passwordSchema.parse(await c.req.json())
    const user = await prisma.user.findUniqueOrThrow({ where: { id: c.get('user').id } })
    if (!(await verifyPassword(body.oldPassword, user.passwordHash))) {
      throw new HttpError(400, '原密码不正确')
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(body.newPassword) }
    })
    await prisma.session.deleteMany({
      where: { userId: user.id, NOT: { id: c.get('sessionId') } }
    })
    return c.json({ ok: true })
  } catch (err) {
    return jsonError(c, err)
  }
})

meRoutes.post('/avatar', async (c) => {
  try {
    const form = await c.req.parseBody()
    const file = form.file
    if (!file || typeof file === 'string') throw new HttpError(400, '请上传 file 字段')
    const buf = Buffer.from(await file.arrayBuffer())
    if (buf.length > 2 * 1024 * 1024) throw new HttpError(400, '头像不能超过 2MB')
    const ext = (extname(file.name || '') || '.png').toLowerCase()
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      throw new HttpError(400, '仅支持 png/jpg/webp/gif')
    }
    await mkdir(env.uploadDir, { recursive: true })
    const name = `${c.get('user').id}-${randomBytes(6).toString('hex')}${ext}`
    await writeFile(join(env.uploadDir, name), buf)
    const avatarUrl = `/uploads/${name}`
    const user = await prisma.user.update({
      where: { id: c.get('user').id },
      data: { avatarUrl }
    })
    return c.json(userPublic(user))
  } catch (err) {
    return jsonError(c, err)
  }
})
