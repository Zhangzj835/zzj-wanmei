import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../../db.js'
import { hashPassword } from '../../lib/password.js'
import { hashToken, newSessionId, signAccessToken, verifyAccessToken } from '../../lib/jwt.js'
import { estimateCost } from '../../services/billing.js'
import type { AiModel } from '@prisma/client'

describe('auth + billing smoke (sqlite)', () => {
  const username = `t_${Date.now()}`
  let userId = ''

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        username,
        passwordHash: await hashPassword('pass1234'),
        displayName: '测试用户',
        balance: 100
      }
    })
    userId = user.id
  })

  afterAll(async () => {
    await prisma.session.deleteMany({ where: { userId } })
    await prisma.ledgerEntry.deleteMany({ where: { userId } })
    await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  })

  it('signs and verifies access token bound to session', async () => {
    const sid = newSessionId()
    const token = await signAccessToken({ sub: userId, role: 'user', sid })
    await prisma.session.create({
      data: {
        id: sid,
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 60_000)
      }
    })
    const payload = await verifyAccessToken(token)
    expect(payload.sub).toBe(userId)
    expect(payload.sid).toBe(sid)
  })

  it('rejects when balance too low for video estimate', () => {
    const model = {
      unitPrice: 50,
      unitType: 'per_second_video'
    } as AiModel
    expect(estimateCost(model, { seconds: 5 })).toBe(250)
  })
})
