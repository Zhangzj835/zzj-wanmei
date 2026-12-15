import type { User } from '@prisma/client'
import { env } from '../env.js'

export function publicAvatarUrl(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null
  if (/^https?:\/\//i.test(avatarUrl)) return avatarUrl
  return `${env.publicBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`
}

export function userPublic(user: User): {
  userId: string
  username: string
  displayName: string
  avatarUrl: string | null
  balance: number
  role: string
  status: string
} {
  return {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: publicAvatarUrl(user.avatarUrl),
    balance: user.balance,
    role: user.role,
    status: user.status
  }
}
