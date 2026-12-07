import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { app } from './index.js'
import { prisma } from './db.js'
import { hashPassword } from './lib/password.js'

describe('http api', () => {
  const username = `http_${Date.now()}`
  const password = 'pass1234'
  let token = ''

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        username,
        passwordHash: await hashPassword(password),
        displayName: 'HTTP用户',
        balance: 500
      }
    })
  })

  afterAll(async () => {
    const u = await prisma.user.findUnique({ where: { username } })
    if (u) {
      await prisma.session.deleteMany({ where: { userId: u.id } })
      await prisma.usageJob.deleteMany({ where: { userId: u.id } })
      await prisma.ledgerEntry.deleteMany({ where: { userId: u.id } })
      await prisma.user.delete({ where: { id: u.id } })
    }
  })

  it('login + me + insufficient balance on video', async () => {
    const loginRes = await app.request('/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })
    expect(loginRes.status).toBe(200)
    const loginBody = (await loginRes.json()) as { accessToken: string; balance: number }
    expect(loginBody.accessToken).toBeTruthy()
    token = loginBody.accessToken
    expect(loginBody.balance).toBe(500)

    const meRes = await app.request('/v1/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
    expect(meRes.status).toBe(200)
    const me = (await meRes.json()) as { displayName: string }
    expect(me.displayName).toBe('HTTP用户')

    // zero out balance then call chat model that needs cost
    const user = await prisma.user.findUniqueOrThrow({ where: { username } })
    await prisma.user.update({ where: { id: user.id }, data: { balance: 0 } })

    const chatRes = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'wanmei-chat',
        messages: [{ role: 'user', content: 'hi' }]
      })
    })
    expect(chatRes.status).toBe(402)
    const err = (await chatRes.json()) as { code?: string }
    expect(err.code).toBe('INSUFFICIENT_BALANCE')
  })
})
