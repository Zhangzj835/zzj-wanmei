const MAX_STRING = 80_000

/** 将任意结果裁剪为可写入任务历史的纯 JSON 对象 */
export function toHistoryPayload(value: unknown): Record<string, unknown> | undefined {
  if (value == null) return undefined
  try {
    const cloned = JSON.parse(JSON.stringify(value), (_key, v: unknown) => {
      if (typeof v === 'string' && v.length > MAX_STRING) {
        return `${v.slice(0, MAX_STRING)}\n…(已截断)`
      }
      return v
    }) as unknown
    if (!cloned || typeof cloned !== 'object' || Array.isArray(cloned)) {
      return { value: cloned as unknown }
    }
    return cloned as Record<string, unknown>
  } catch {
    return undefined
  }
}
