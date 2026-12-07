import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { mkdir } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from './env.js'
import { HttpError, jsonError } from './lib/errors.js'
import { adminRoutes } from './routes/admin/index.js'
import { authRoutes } from './routes/v1/auth.js'
import { meRoutes } from './routes/v1/me.js'
import { proxyRoutes } from './routes/v1/proxy.js'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')

await mkdir(env.uploadDir, { recursive: true })

const app = new Hono()

app.use(
  '*',
  cors({
    origin: '*',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
  })
)

app.onError((err, c) => jsonError(c, err instanceof HttpError ? err : err))

app.get('/health', (c) => c.json({ ok: true, service: 'wanmei-server', version: '0.3.0' }))

const uploadRel = relative(root, env.uploadDir).replace(/\\/g, '/') || 'uploads'
app.use(
  '/uploads/*',
  serveStatic({
    root: root,
    rewriteRequestPath: (p) => p.replace(/^\/uploads/, `/${uploadRel}`)
  })
)

app.route('/v1/auth', authRoutes)
app.route('/v1/me', meRoutes)
app.route('/v1', proxyRoutes)
app.route('/admin/api', adminRoutes)

app.notFound((c) => c.json({ message: 'Not Found' }, 404))

export { app }

const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') ||
    process.argv[1].endsWith('index.js') ||
    process.argv[1].includes(`${'server'}${'/src/index'}`) ||
    process.argv[1].includes(`${'server'}\\src\\index`))

if (isMain || process.env.WANMEI_SERVER_LISTEN === '1') {
  serve({ fetch: app.fetch, port: env.port }, (info) => {
    console.log(`[wanmei-server] http://127.0.0.1:${info.port}`)
  })
}
