import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import { env } from '../env.js'

const secret = () => new TextEncoder().encode(env.jwtSecret)

export type TokenPayload = {
  sub: string
  role: 'user' | 'admin'
  sid: string
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function newSessionId(): string {
  return randomBytes(16).toString('hex')
}

export async function signAccessToken(payload: TokenPayload, expiresIn = '7d'): Promise<string> {
  return new SignJWT({ role: payload.role, sid: payload.sid })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret())
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, secret())
  const sub = payload.sub
  const role = payload.role
  const sid = payload.sid
  if (!sub || (role !== 'user' && role !== 'admin') || typeof sid !== 'string') {
    throw new Error('无效令牌')
  }
  return { sub, role, sid }
}
