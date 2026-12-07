import type { WfShot } from '../../../shared/workflow-types'

export interface InterpContext {
  topic?: string
  text?: string
  markdown?: string
  shot?: WfShot
  input?: Record<string, unknown>
}

/**
 * 有限插值：{{topic}} {{text}} {{shot.visual}} {{shot.voiceover}} {{shot.index}} {{input.xxx}}
 */
export function interpolateTemplate(template: string, ctx: InterpContext): string {
  if (!template) return ''
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, path: string) => {
    const value = resolvePath(path, ctx)
    if (value == null) return ''
    return String(value)
  })
}

function resolvePath(path: string, ctx: InterpContext): unknown {
  const parts = path.split('.')
  if (parts[0] === 'shot' && ctx.shot) {
    return (ctx.shot as unknown as Record<string, unknown>)[parts[1]]
  }
  if (parts[0] === 'input' && ctx.input) {
    return ctx.input[parts[1]]
  }
  if (parts.length === 1) {
    const key = parts[0]
    if (key === 'topic') return ctx.topic ?? ctx.input?.topic
    if (key === 'text') return ctx.text ?? ctx.input?.text ?? ctx.input?.prompt
    if (key === 'markdown') return ctx.markdown ?? ctx.input?.markdown
  }
  return undefined
}
