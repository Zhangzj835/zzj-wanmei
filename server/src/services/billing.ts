import type { AiModel, LedgerReason } from '@prisma/client'
import { prisma } from '../db.js'
import { HttpError } from '../lib/errors.js'

function metaStr(meta?: unknown): string | undefined {
  if (meta === undefined) return undefined
  return JSON.stringify(meta)
}

export function estimateCost(
  model: AiModel,
  usage?: { tokens?: number; images?: number; seconds?: number; requests?: number }
): number {
  switch (model.unitType) {
    case 'per_1k_tokens': {
      const tokens = usage?.tokens ?? 1000
      return Math.max(1, Math.ceil((tokens / 1000) * model.unitPrice))
    }
    case 'per_image': {
      const n = usage?.images ?? 1
      return Math.max(1, n * model.unitPrice)
    }
    case 'per_request': {
      const n = usage?.requests ?? 1
      return Math.max(1, n * model.unitPrice)
    }
    case 'per_second_video': {
      const sec = usage?.seconds ?? 5
      return Math.max(1, Math.ceil(sec * model.unitPrice))
    }
    default:
      return model.unitPrice
  }
}

export async function ensureBalance(userId: string, need: number): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw new HttpError(404, '用户不存在')
  if (user.balance < need) {
    throw new HttpError(402, `余额不足（需要 ${need}，当前 ${user.balance}）`, 'INSUFFICIENT_BALANCE')
  }
}

export async function applyLedger(
  userId: string,
  delta: number,
  reason: LedgerReason,
  opts?: { refJobId?: string; meta?: unknown }
): Promise<{ balanceAfter: number }> {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } })
    if (!user) throw new HttpError(404, '用户不存在')
    const next = user.balance + delta
    if (next < 0) {
      throw new HttpError(402, `余额不足（需要 ${-delta}，当前 ${user.balance}）`, 'INSUFFICIENT_BALANCE')
    }
    const updated = await tx.user.update({
      where: { id: userId },
      data: { balance: next }
    })
    await tx.ledgerEntry.create({
      data: {
        userId,
        delta,
        balanceAfter: updated.balance,
        reason,
        refJobId: opts?.refJobId,
        meta: metaStr(opts?.meta)
      }
    })
    return { balanceAfter: updated.balance }
  })
}

export async function recharge(
  userId: string,
  amount: number,
  meta?: unknown
): Promise<{ balanceAfter: number }> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new HttpError(400, '充值金额须为正整数')
  }
  return applyLedger(userId, amount, 'recharge', { meta })
}

export async function adjustBalance(
  userId: string,
  delta: number,
  meta?: unknown
): Promise<{ balanceAfter: number }> {
  if (!Number.isInteger(delta) || delta === 0) {
    throw new HttpError(400, '调整金额须为非零整数')
  }
  return applyLedger(userId, delta, 'adjust', { meta })
}

export async function consume(
  userId: string,
  amount: number,
  refJobId?: string,
  meta?: unknown
): Promise<{ balanceAfter: number }> {
  if (amount <= 0) return { balanceAfter: (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).balance }
  return applyLedger(userId, -amount, 'consume', { refJobId, meta })
}

/** 预扣冻结：从余额扣除并记 freeze */
export async function freeze(
  userId: string,
  amount: number,
  refJobId: string,
  meta?: unknown
): Promise<{ balanceAfter: number }> {
  if (amount <= 0) throw new HttpError(400, '冻结金额无效')
  return applyLedger(userId, -amount, 'freeze', { refJobId, meta })
}

/** 解冻退回 */
export async function unfreeze(
  userId: string,
  amount: number,
  refJobId: string,
  meta?: unknown
): Promise<{ balanceAfter: number }> {
  if (amount <= 0) return { balanceAfter: (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).balance }
  return applyLedger(userId, amount, 'unfreeze', { refJobId, meta })
}

export async function settleFrozen(
  userId: string,
  frozenAmount: number,
  finalCost: number,
  refJobId: string
): Promise<void> {
  if (finalCost === frozenAmount) return
  if (finalCost > frozenAmount) {
    await consume(userId, finalCost - frozenAmount, refJobId, { settle: 'extra' })
  } else {
    await unfreeze(userId, frozenAmount - finalCost, refJobId, { settle: 'refund' })
  }
}
