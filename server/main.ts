import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { serveStatic } from '@hono/node-server/serve-static'
import { createApp } from './app.ts'
import { openDatabase } from './db/node.ts'
import { loadEnv } from './env.ts'
import { RateLimiter } from './lib/rate-limit.ts'
import { mockGateway, zarinpal } from './services/payments.ts'
import { consoleSms, kavenegar } from './services/sms.ts'

let env
try { env = loadEnv(process.env) } catch (e) { console.error((e as Error).message); process.exit(1) }
const production = env.APP_MODE === 'production'
const db = openDatabase(env.DATABASE_PATH)
const limiter = new RateLimiter()

const app = createApp({
  db, limiter,
  sms: env.SMS_PROVIDER === 'kavenegar' ? kavenegar({ apiKey: env.KAVENEGAR_API_KEY, otpTemplate: env.KAVENEGAR_OTP_TEMPLATE, guardianTemplate: env.KAVENEGAR_GUARDIAN_TEMPLATE }) : consoleSms,
  gateway: env.PAYMENT_GATEWAY === 'zarinpal' ? zarinpal({ merchantId: env.ZARINPAL_MERCHANT_ID, sandbox: env.ZARINPAL_SANDBOX }) : mockGateway(),
  config: { production, origin: env.APP_ORIGIN, dataKey: env.DATA_KEY },
  // آخرین آدرس X-Forwarded-For را پروکسی خودمان نوشته؛ بقیه را کاربر می‌تواند جعل کند.
  getIp: (c) => (env.TRUST_PROXY && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || getConnInfo(c).remote.address || 'unknown',
})

// در توسعه، رابط کاربری را Vite سرو می‌کند؛ این مسیر فقط برای نسخهٔ ساخته‌شده در dist است.
const web = fileURLToPath(new URL(import.meta.url.includes('/dist/server/') ? '../web' : '../dist/web', import.meta.url))
try {
  const html = readFileSync(`${web}/index.html`, 'utf8')
  const root = relative(process.cwd(), web) || '.'
  app.use('/assets/*', async (c, next) => { await next(); if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable') })
  app.use('*', serveStatic({ root, index: '__none__' }))
  app.get('*', (c) => (/\.[a-z0-9]+$/i.test(c.req.path) ? c.notFound() : c.html(html, 200, { 'Cache-Control': 'no-cache' })))
} catch { console.log('[web] نسخهٔ ساخته‌شده پیدا نشد؛ فقط API فعال است.') }

const cleanup = () => {
  const now = Date.now()
  db.run('DELETE FROM sessions WHERE expires_at < ?', now)
  db.run('DELETE FROM otps WHERE expires_at < ?', now - 86_400_000)
  db.run('DELETE FROM audit_log WHERE created_at < ?', now - 365 * 86_400_000)
  limiter.sweep()
}
cleanup()
setInterval(cleanup, 3_600_000).unref()

const server = serve({ fetch: app.fetch, port: env.PORT }, () => {
  console.log(`هم‌مسیر روی پورت ${env.PORT} آماده است${production ? '' : ' (حالت آزمایشی: پیامک و پرداخت شبیه‌سازی می‌شوند)'}`)
})
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref() })
