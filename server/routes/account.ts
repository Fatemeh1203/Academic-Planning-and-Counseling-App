import { Hono } from 'hono'
import { z } from 'zod'
import { FIELD_IDS, LEVEL_IDS } from '../../shared/catalog.ts'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { hashPassword, open, verifyPassword } from '../lib/crypto.ts'
import { AppError, badInput, notFound } from '../lib/errors.ts'
import { body, code, mobile, param, password, text } from '../lib/http.ts'
import { clearToken } from '../lib/session-cookie.ts'
import { audit } from '../services/audit.ts'
import { isMinor, meDto } from '../services/auth.ts'
import { eraseCommunity } from '../services/community.ts'
import { consumeOtp, issueOtp } from '../services/otp.ts'

export function accountRoutes(deps: Deps) {
  const { db, sms, limiter, config } = deps
  const app = new Hono<AppEnv>()
  const me = (id: string) => meDto(db, db.get<UserRow>('SELECT * FROM users WHERE id = ?', id)!)

  const confirmPassword = async (u: UserRow, given: string) => {
    limiter.take(`confirm:${u.id}`, 6, 15 * 60_000)
    if (!(await verifyPassword(given, u.password_hash))) throw badInput('گذرواژهٔ فعلی درست نیست.')
  }

  app.get('/', (c) => c.json(meDto(db, c.var.user)))

  app.patch('/', async (c) => {
    const b = await body(c, z.object({
      name: text(60, 'نام').optional(),
      level: z.enum(LEVEL_IDS).optional(), field: z.enum(FIELD_IDS).optional(),
      availability: z.array(z.number().int().min(0).max(840)).length(7).optional(),
      dayStartMin: z.number().int().min(300).max(1320).optional(),
      shareProgress: z.boolean().optional(), onboarded: z.literal(true).optional(),
    }))
    const u = c.var.user
    db.run('UPDATE users SET name=?, level=?, field=?, availability=?, day_start_min=?, share_progress=?, onboarded_at=? WHERE id=?',
      b.name ?? u.name, b.level ?? u.level, b.field ?? u.field, b.availability ? JSON.stringify(b.availability) : u.availability,
      b.dayStartMin ?? u.day_start_min, b.shareProgress === undefined ? u.share_progress : +b.shareProgress,
      u.onboarded_at ?? (b.onboarded ? Date.now() : null), u.id)
    if (b.shareProgress !== undefined) audit(db, u.id, b.shareProgress ? 'progress.shared' : 'progress.unshared', u.id)
    return c.json(me(u.id))
  })

  // ---- رضایت والد
  app.post('/guardian/request', async (c) => {
    const b = await body(c, z.object({ mobile }))
    const u = c.var.user
    if (!isMinor(u)) throw badInput('برای حساب تو رضایت والد لازم نیست.')
    if (b.mobile === u.mobile) throw badInput('شمارهٔ والد باید با شمارهٔ خودت فرق داشته باشه.')
    const otp = issueOtp(deps, b.mobile, 'guardian', deps.getIp(c), u.id)
    try { await sms.guardianConsent(b.mobile, otp) } catch { throw new AppError(502, 'sms_failed', 'پیامک نرفت. چند دقیقه دیگه امتحان کن.') }
    return c.json({ ok: true, ...(config.production ? {} : { demoCode: otp }) })
  })
  app.post('/guardian/confirm', async (c) => {
    const b = await body(c, z.object({ mobile, code }))
    const u = c.var.user
    consumeOtp(deps, b.mobile, 'guardian', b.code, u.id)
    db.run('UPDATE users SET guardian_mobile = ?, guardian_consent_at = ? WHERE id = ?', b.mobile, Date.now(), u.id)
    audit(db, u.id, 'guardian.confirmed', u.id, deps.getIp(c))
    return c.json(me(u.id))
  })

  // ---- امنیت
  app.post('/password', async (c) => {
    const b = await body(c, z.object({ current: z.string().max(128), next: password }))
    const u = c.var.user
    await confirmPassword(u, b.current)
    const hash = await hashPassword(b.next)
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', hash, u.id)
    db.run('DELETE FROM sessions WHERE user_id = ? AND id_hash <> ?', u.id, c.var.sessionHash)
    audit(db, u.id, 'password.changed', u.id, deps.getIp(c))
    return c.json({ ok: true })
  })
  app.get('/sessions', (c) => c.json(
    db.all<{ public_id: string; user_agent: string; created_at: number; last_seen_at: number; id_hash: string }>('SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC', c.var.user.id, Date.now())
      .map((s) => ({ id: s.public_id, userAgent: s.user_agent, createdAt: s.created_at, lastSeenAt: s.last_seen_at, current: s.id_hash === c.var.sessionHash }))))
  app.delete('/sessions/:id', (c) => {
    if (!db.run('DELETE FROM sessions WHERE public_id = ? AND user_id = ?', param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })

  // ---- مالکیت داده
  app.get('/export', (c) => {
    const id = c.var.user.id
    const own = (t: string) => db.all<Record<string, unknown>>(`SELECT * FROM ${t} WHERE user_id = ?`, id)
    const { password_hash: _, ...profile } = c.var.user
    audit(db, id, 'data.exported', id, deps.getIp(c))
    return c.json({
      profile, subjects: own('subjects'), blocks: own('blocks'), exams: own('exams'), focus: own('focus_sessions'), courses: own('courses'),
      posts: own('posts'), comments: own('comments'), votes: own('votes'), reports: own('reports'), trackSteps: own('track_steps'),
      payments: own('payments').map(({ authority: _a, ...p }) => p), subscriptions: own('subscriptions'),
      messages: db.all<{ from_student: number; body_enc: string; created_at: number }>('SELECT from_student, body_enc, created_at FROM messages WHERE student_id = ? ORDER BY created_at', id)
        .map((m) => ({ from: m.from_student ? 'me' : 'counselor', at: m.created_at, body: open(config.dataKey, m.body_enc, id) })),
    })
  })
  app.post('/delete', async (c) => {
    const b = await body(c, z.object({ password: z.string().max(128) }))
    const u = c.var.user
    if (u.role !== 'student') throw badInput('حساب کارکنان را فقط مدیر می‌تواند غیرفعال کند.')
    await confirmPassword(u, b.password)
    db.tx(() => {
      // نوبت‌های آینده برای دیگران آزاد می‌شود و متن نوبت‌های گذشته پاک می‌شود.
      db.run('UPDATE slots SET student_id=NULL, booked_at=NULL, topic_enc=NULL, note_enc=NULL, meeting_url=NULL WHERE student_id = ?', u.id)
      eraseCommunity(db, u.id)
      db.run('DELETE FROM otps WHERE mobile = ?', u.mobile)
      db.run('DELETE FROM users WHERE id = ?', u.id)
    })
    audit(db, null, 'account.deleted', u.id)
    clearToken(c, config.production)
    return c.json({ ok: true })
  })
  return app
}
