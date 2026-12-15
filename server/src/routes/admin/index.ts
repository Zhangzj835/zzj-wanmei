import { Hono } from 'hono'
import { z } from 'zod'
import { prisma } from '../../db.js'
import { HttpError, jsonError } from '../../lib/errors.js'
import { hashPassword } from '../../lib/password.js'
import { requireAdmin, type AuthVars } from '../../middleware/auth.js'
import { adjustBalance, recharge } from '../../services/billing.js'
import { userPublic } from '../../services/user-dto.js'

const createUserSchema = z.object({
  username: z.string().min(2).max(64),
  password: z.string().min(6).max(128),
  displayName: z.string().min(1).max(64).optional(),
  balance: z.number().int().min(0).optional(),
  role: z.enum(['user', 'admin']).optional()
})

const rechargeSchema = z.object({
  amount: z.number().int().positive()
})

const adjustSchema = z.object({
  delta: z.number().int()
})

const modelSchema = z.object({
  modelId: z.string().min(1),
  label: z.string().min(1),
  capability: z.enum(['chat', 'image', 'audio', 'video', 'inpaint']),
  upstreamProvider: z.string().min(1),
  upstreamModel: z.string().min(1),
  unitPrice: z.number().int().min(0),
  unitType: z.enum(['per_1k_tokens', 'per_image', 'per_request', 'per_second_video']),
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().optional()
})

export const adminRoutes = new Hono<{ Variables: AuthVars }>()

adminRoutes.use('*', requireAdmin)

adminRoutes.get('/me', async (c) => c.json(userPublic(c.get('user'))))

adminRoutes.get('/users', async (c) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } })
    return c.json({ data: users.map(userPublic) })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.post('/users', async (c) => {
  try {
    const body = createUserSchema.parse(await c.req.json())
    const exists = await prisma.user.findUnique({ where: { username: body.username } })
    if (exists) throw new HttpError(409, '用户名已存在')
    const user = await prisma.user.create({
      data: {
        username: body.username.trim(),
        passwordHash: await hashPassword(body.password),
        displayName: body.displayName?.trim() || body.username.trim(),
        balance: body.balance ?? 0,
        role: body.role || 'user'
      }
    })
    return c.json(userPublic(user), 201)
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.patch('/users/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = z
      .object({
        displayName: z.string().min(1).max(64).optional(),
        status: z.enum(['active', 'disabled']).optional(),
        role: z.enum(['user', 'admin']).optional(),
        password: z.string().min(6).max(128).optional()
      })
      .parse(await c.req.json())
    const data: Record<string, unknown> = {}
    if (body.displayName) data.displayName = body.displayName.trim()
    if (body.status) data.status = body.status
    if (body.role) data.role = body.role
    if (body.password) data.passwordHash = await hashPassword(body.password)
    const user = await prisma.user.update({ where: { id }, data })
    return c.json(userPublic(user))
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.post('/users/:id/recharge', async (c) => {
  try {
    const id = c.req.param('id')
    const body = rechargeSchema.parse(await c.req.json())
    const { balanceAfter } = await recharge(id, body.amount, { by: c.get('user').id })
    const user = await prisma.user.findUniqueOrThrow({ where: { id } })
    return c.json({ ...userPublic(user), balance: balanceAfter })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.post('/users/:id/adjust', async (c) => {
  try {
    const id = c.req.param('id')
    const body = adjustSchema.parse(await c.req.json())
    const { balanceAfter } = await adjustBalance(id, body.delta, { by: c.get('user').id })
    const user = await prisma.user.findUniqueOrThrow({ where: { id } })
    return c.json({ ...userPublic(user), balance: balanceAfter })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.get('/models', async (c) => {
  try {
    const data = await prisma.aiModel.findMany({ orderBy: [{ sortOrder: 'asc' }, { modelId: 'asc' }] })
    return c.json({ data })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.post('/models', async (c) => {
  try {
    const body = modelSchema.parse(await c.req.json())
    const row = await prisma.aiModel.create({
      data: {
        ...body,
        enabled: body.enabled ?? true,
        sortOrder: body.sortOrder ?? 0
      }
    })
    return c.json(row, 201)
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.patch('/models/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = modelSchema.partial().parse(await c.req.json())
    const row = await prisma.aiModel.update({ where: { id }, data: body })
    return c.json(row)
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.delete('/models/:id', async (c) => {
  try {
    await prisma.aiModel.delete({ where: { id: c.req.param('id') } })
    return c.json({ ok: true })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.get('/ledger', async (c) => {
  try {
    const userId = c.req.query('userId') || undefined
    const take = Math.min(Number(c.req.query('limit') || 100), 500)
    const data = await prisma.ledgerEntry.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      include: { user: { select: { username: true, displayName: true } } }
    })
    return c.json({ data })
  } catch (err) {
    return jsonError(c, err)
  }
})

adminRoutes.get('/usage', async (c) => {
  try {
    const userId = c.req.query('userId') || undefined
    const take = Math.min(Number(c.req.query('limit') || 100), 500)
    const data = await prisma.usageJob.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      include: { user: { select: { username: true, displayName: true } } }
    })
    return c.json({ data })
  } catch (err) {
    return jsonError(c, err)
  }
})
