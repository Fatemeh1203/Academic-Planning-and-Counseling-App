import { Hono } from 'hono'
import { z } from 'zod'
import { ageFrom } from '../../shared/dates.ts'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { hashPassword, verifyPassword } from '../lib/crypto.ts'
import { AppError, badInput } from '../lib/errors.ts'
import { body, code, mobile, password, text } from '../lib/http.ts'
import { audit } from '../services/audit.ts'
import { meDto, requireUser, startSession } from '../services/auth.ts'
import { consumeOtp, issueOtp } from '../services/otp.ts'
import { clearToken } from '../lib/session-cookie.ts'

const MIN15 = 15 * 60_000

export function authRoutes(deps: Deps) {
  const { db, sms, limiter, config } = deps
  const app = new Hono<AppEnv>()
  const byMobile = (m: string) => db.get<UserRow>('SELECT * FROM users WHERE mobile = ?', m)
  const demoCode = (c: string) => (config.production ? {} : { demoCode: c })

  app.post('/otp', async (c) => {
    const b = await body(c, z.object({ mobile, purpose: z.enum(['signup', 'reset']) }))
    const otp = issueOtp(deps, b.mobile, b.purpose, deps.getIp(c))
    // پاسخ برای شمارهٔ ثبت‌شده و ثبت‌نشده یکی است تا کسی نتواند فهرست کاربران را حدس بزند.
    if (b.purpose === 'reset') {
      if (byMobile(b.mobile)) sms.otp(b.mobile, otp).catch((e) => console.error('[sms]', e.message))
    } else {
      try { await sms.otp(b.mobile, otp) } catch (e) { console.error('[sms]', (e as Error).message); throw new AppError(502, 'sms_failed', 'پیامک ارسال نشد. چند دقیقه دیگر امتحان کنید.') }
    }
    return c.json({ ok: true, ...demoCode(otp) })
  })

  app.post('/signup', async (c) => {
    const b = await body(c, z.object({
      mobile, code, password, name: text(60, 'نام'),
      birthYear: z.number().int().min(1320).max(1420), birthMonth: z.number().int().min(1).max(12),
      acceptTerms: z.literal(true, 'برای ساخت حساب باید شرایط و حریم خصوصی را بپذیرید.'),
    }))
    if (ageFrom(b.birthYear, b.birthMonth) < 13) throw badInput('ساخت حساب از ۱۳ سالگی ممکن است.')
    limiter.take(`signup-ip:${deps.getIp(c)}`, 20, 3_600_000)
    consumeOtp(deps, b.mobile, 'signup', b.code)
    if (byMobile(b.mobile)) throw new AppError(409, 'exists', 'با این شماره حساب دارید. وارد شوید یا گذرواژه را بازیابی کنید.')
    const id = crypto.randomUUID()
    db.run('INSERT INTO users (id, mobile, name, password_hash, birth_year, birth_month, created_at) VALUES (?,?,?,?,?,?,?)', id, b.mobile, b.name, await hashPassword(b.password), b.birthYear, b.birthMonth, Date.now())
    const user = byMobile(b.mobile)!
    startSession(c, deps, user)
    audit(db, id, 'account.created', id, deps.getIp(c))
    return c.json(meDto(db, user))
  })

  app.post('/login', async (c) => {
    const b = await body(c, z.object({ mobile, password: z.string().min(1, 'گذرواژه را بنویسید.').max(128), code: code.optional() }))
    const ip = deps.getIp(c)
    limiter.take(`login-ip:${ip}`, 30, MIN15)
    limiter.take(`login:${b.mobile}:${ip}`, 6, MIN15)
    limiter.take(`login-all:${b.mobile}`, 30, 60 * 60_000)
    const user = byMobile(b.mobile)
    if (!(await verifyPassword(b.password, user?.password_hash)) || !user || user.disabled_at) {
      audit(db, user?.id ?? null, 'login.failed', user?.id ?? null, ip)
      throw new AppError(401, 'bad_login', 'شمارهٔ موبایل یا گذرواژه درست نیست.')
    }
    if (user.role !== 'student') {
      if (!b.code) {
        const otp = issueOtp(deps, user.mobile, 'login', ip)
        try { await sms.otp(user.mobile, otp) } catch { throw new AppError(502, 'sms_failed', 'پیامک ارسال نشد. چند دقیقه دیگر امتحان کنید.') }
        return c.json({ needsCode: true, ...demoCode(otp) })
      }
      consumeOtp(deps, user.mobile, 'login', b.code)
    }
    limiter.clear(`login:${b.mobile}:${ip}`)
    startSession(c, deps, user)
    audit(db, user.id, 'login.ok', user.id, ip)
    return c.json(meDto(db, user))
  })

  app.post('/reset', async (c) => {
    const b = await body(c, z.object({ mobile, code, password }))
    limiter.take(`reset-ip:${deps.getIp(c)}`, 20, 3_600_000)
    consumeOtp(deps, b.mobile, 'reset', b.code)
    const user = byMobile(b.mobile)
    if (!user) throw badInput('کد درست نیست یا زمانش گذشته. کد تازه بگیرید.')
    const hash = await hashPassword(b.password)
    db.tx(() => {
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', hash, user.id)
      db.run('DELETE FROM sessions WHERE user_id = ?', user.id)
    })
    audit(db, user.id, 'password.reset', user.id, deps.getIp(c))
    return c.json({ ok: true })
  })

  app.post('/logout', requireUser(deps), (c) => {
    db.run('DELETE FROM sessions WHERE id_hash = ?', c.var.sessionHash)
    clearToken(c, config.production)
    return c.json({ ok: true })
  })
  return app
}
