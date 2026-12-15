import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class HttpError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

export function jsonError(c: Context, err: unknown): Response {
  if (err instanceof HttpError) {
    return c.json({ message: err.message, error: err.message, code: err.code }, err.status)
  }
  const message = err instanceof Error ? err.message : String(err)
  console.error('[server]', err)
  return c.json({ message, error: message }, 500)
}
