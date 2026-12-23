import { Hono } from 'hono'
import { z } from 'zod'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { seal } from '../lib/crypto.ts'
import { AppError, badInput, needsPlan } from '../lib/errors.ts'
import { body, param, text } from '../lib/http.ts'
import { requireGuardian } from '../services/auth.ts'
import { listMessages, sendMessage, slotDto, type SlotRow } from '../services/counsel.ts'
import { activeSub, assignCounselor } from '../services/subscriptions.ts'

const HOUR = 3_600_000

/** سمت دانش‌آموزِ بخش مشاوره. */
export function counselingRoutes(deps: Deps) {
  const { db, limiter, config } = deps
  const app = new Hono<AppEnv>()

  app.use(async (c, next) => {
    if (!c.var.ent.chat) throw needsPlan('گفت‌وگو و جلسه با مشاور در پلن «مشاور» فعال می‌شود.')
    requireGuardian(c.var.user)
    if (!c.var.user.counselor_id) {
      assignCounselor(db, c.var.user.id)
      c.set('user', db.get<UserRow>('SELECT * FROM users WHERE id = ?', c.var.user.id)!)
    }
    await next()
  })
  const counselorOf = (u: UserRow) => {
    if (!u.counselor_id) throw new AppError(409, 'no_counselor', 'هنوز مشاوری برای شما تعیین نشده است. به‌زودی خبر می‌دهیم.')
    return u.counselor_id
  }
  /** جلسه‌های رزروشده در همین دورهٔ اشتراک. */
  const used = (userId: string) => {
    const sub = activeSub(db, userId)!
    return db.get<{ n: number }>('SELECT COUNT(*) AS n FROM slots WHERE student_id = ? AND booked_at >= ?', userId, sub.starts_at)!.n
  }

  app.get('/', (c) => {
    const u = c.var.user, now = Date.now()
    const counselor = u.counselor_id ? db.get<{ name: string }>('SELECT name FROM users WHERE id = ?', u.counselor_id)! : null
    return c.json({
      counselor, shareProgress: !!u.share_progress,
      remaining: Math.max(0, c.var.ent.sessionsPerPeriod - used(u.id)),
      mine: db.all<SlotRow>('SELECT * FROM slots WHERE student_id = ? ORDER BY starts_at DESC LIMIT 20', u.id).map((s) => {
        const { note: _private, ...rest } = slotDto(deps, s)
        return rest
      }),
      open: u.counselor_id
        ? db.all('SELECT id, starts_at AS startsAt, duration_min AS durationMin FROM slots WHERE counselor_id = ? AND student_id IS NULL AND starts_at > ? ORDER BY starts_at LIMIT 40', u.counselor_id, now + 2 * HOUR)
        : [],
    })
  })
  app.get('/messages', (c) => c.json(listMessages(deps, c.var.user.id, counselorOf(c.var.user), 'student')))
  app.post('/messages', async (c) => {
    const b = await body(c, z.object({ body: text(2000, 'پیام') })), u = c.var.user
    limiter.take(`msg:${u.id}`, 60, HOUR)
    sendMessage(deps, u.id, counselorOf(u), true, b.body)
    return c.json({ ok: true })
  })

  app.post('/slots/:id/book', async (c) => {
    const b = await body(c, z.object({ topic: text(300, 'موضوع جلسه') })), u = c.var.user, sid = param(c)
    if (used(u.id) >= c.var.ent.sessionsPerPeriod) throw badInput('جلسه‌های این دوره را رزرو کرده‌اید.')
    // شرط student_id IS NULL رزرو هم‌زمان دو نفر را ناممکن می‌کند.
    const r = db.run('UPDATE slots SET student_id=?, booked_at=?, topic_enc=? WHERE id=? AND counselor_id=? AND student_id IS NULL AND starts_at > ?',
      u.id, Date.now(), seal(config.dataKey, b.topic, sid), sid, counselorOf(u), Date.now() + 2 * HOUR)
    if (!r.changes) throw new AppError(409, 'slot_taken', 'این نوبت دیگر آزاد نیست. نوبت دیگری انتخاب کنید.')
    return c.json({ ok: true })
  })
  app.post('/slots/:id/cancel', (c) => {
    const r = db.run('UPDATE slots SET student_id=NULL, booked_at=NULL, topic_enc=NULL, meeting_url=NULL, note_enc=NULL WHERE id=? AND student_id=? AND starts_at > ?', param(c), c.var.user.id, Date.now() + 24 * HOUR)
    if (!r.changes) throw badInput('لغو جلسه تا ۲۴ ساعت پیش از شروع ممکن است.')
    return c.json({ ok: true })
  })
  return app
}
