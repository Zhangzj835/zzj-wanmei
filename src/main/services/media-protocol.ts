import { existsSync } from 'fs'
import { normalize } from 'path'
import { pathToFileURL } from 'url'
import { net, protocol } from 'electron'

export const MEDIA_SCHEME = 'wanmei-media'

/** 必须在 app ready 之前调用 */
export function registerMediaSchemePrivileged(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
        bypassCSP: true
      }
    }
  ])
}

/** app ready 后注册：把本地文件安全地提供给渲染进程媒体标签 */
export function registerMediaProtocolHandler(): void {
  protocol.handle(MEDIA_SCHEME, (request) => {
    try {
      const url = new URL(request.url)
      const raw = url.searchParams.get('path')
      if (!raw) {
        return new Response('missing path', { status: 400 })
      }
      const filePath = normalize(raw)
      if (!existsSync(filePath)) {
        return new Response('not found', { status: 404 })
      }
      return net.fetch(pathToFileURL(filePath).href)
    } catch (error) {
      return new Response(error instanceof Error ? error.message : String(error), {
        status: 500
      })
    }
  })
}
