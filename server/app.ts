import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import type { AppEnv, Deps } from './context.ts'
import { AppError, forbidden } from './lib/errors.ts'
import { requireRole } from './lib/http.ts'
import { accountRoutes } from './routes/account.ts'
import { adminRoutes } from './routes/admin.ts'
import { authRoutes } from './routes/auth.ts'
import { billingRoutes } from './routes/billing.ts'
import { communityRoutes, moderationRoutes } from './routes/community.ts'
import { counselingRoutes } from './routes/counseling.ts'
import { counselorRoutes } from './routes/counselor.ts'
import { studyRoutes } from './routes/study.ts'
import { requireUser } from './services/auth.ts'

export function createApp(deps: Deps) {
  const { db, config, limiter } = deps
  const app = new Hono<AppEnv>()

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:'], fontSrc: ["'self'"], connectSrc: ["'self'"],
      objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
      ...(config.production ? { upgradeInsecureRequests: [] } : {}),
    },
    xFrameOptions: 'DENY',
    referrerPolicy: 'strict-origin-when-cross-origin',
    strictTransportSecurity: config.production ? 'max-age=31536000; includeSubDomains' : false,
    permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [] },
  }))

  const api = new Hono<AppEnv>()
  api.use(bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: { code: 'too_large', message: 'حجم درخواست زیاد است.' } }, 413) }))
  api.use(async (c, next) => {
    limiter.take(`ip:${deps.getIp(c)}`, 600, 60_000)
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      // دفاع CSRF: مبدأ درخواست باید خود اپ باشد و بدنه فقط JSON (فرم‌های سایت دیگر نمی‌توانند بفرستند).
      const origin = c.req.header('origin'), site = c.req.header('sec-fetch-site')
      const ownOrigin = (o: string) => o === new URL(config.origin).origin || (!config.production && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))
      if ((origin && !ownOrigin(origin)) || (site && site !== 'same-origin')) throw forbidden()
      if (!c.req.header('content-type')?.startsWith('application/json')) throw forbidden()
    }
    await next()
    c.header('Cache-Control', 'no-store')
  })

  api.get('/health', (c) => { db.get('SELECT 1 AS x'); return c.json({ ok: true }) })
  api.get('/config', (c) => {
    const p = db.all<{ id: string; price_toman: number }>('SELECT * FROM plans')
    return c.json({ demo: !config.production, prices: { plus: p.find((x) => x.id === 'plus')!.price_toman, pro: p.find((x) => x.id === 'pro')!.price_toman } })
  })
  api.route('/auth', authRoutes(deps))

  const signedIn = new Hono<AppEnv>()
  signedIn.use(requireUser(deps))
  for (const [path, role, routes] of [
    ['/me', null, accountRoutes(deps)],
    ['/study', 'student', studyRoutes(deps)],
    ['/billing', 'student', billingRoutes(deps)],
    ['/counseling', 'student', counselingRoutes(deps)],
    ['/community', null, communityRoutes(deps)],
    ['/counselor', 'counselor', counselorRoutes(deps)],
    ['/admin', 'admin', adminRoutes(deps)],
    ['/admin/reports', 'admin', moderationRoutes(deps)],
  ] as const) {
    if (role) { signedIn.use(path, requireRole(role)); signedIn.use(`${path}/*`, requireRole(role)) }
    signedIn.route(path, routes)
  }
  api.route('/', signedIn)

  const missing = { error: { code: 'not_found', message: 'موردی پیدا نشد.' } }
  api.all('*', (c) => c.json(missing, 404))
  app.route('/api', api)

  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: { code: e.code, message: e.message } }, e.status)
    console.error('[error]', c.req.method, c.req.path, e)
    return c.json({ error: { code: 'server', message: 'مشکلی در سرور پیش آمد. دوباره امتحان کنید.' } }, 500)
  })
  return app
}
