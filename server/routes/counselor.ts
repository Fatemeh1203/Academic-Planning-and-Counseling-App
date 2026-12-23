import { Hono } from 'hono'
import { z } from 'zod'
import { isISODate, tehranToMs, todayInTehran, addDays } from '../../shared/dates.ts'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { seal } from '../lib/crypto.ts'
import { badInput, forbidden, notFound } from '../lib/errors.ts'
import { body, date, param, text } from '../lib/http.ts'
import { audit } from '../services/audit.ts'
import { listMessages, sendMessage, slotDto, type SlotRow } from '../services/counsel.ts'
import { blockDto, progress, subjectsOf, type BlockRow } from '../services/progress.ts'
import { planOf } from '../services/subscriptions.ts'

/** پنل مشاور: فقط دانش‌آموزان خودش، و پیشرفت فقط با اجازهٔ خود دانش‌آموز. */
export function counselorRoutes(deps: Deps) {
  const { db, limiter, config } = deps
  const app = new Hono<AppEnv>()
  const student = (counselorId: string, sid: string) => {
    const s = db.get<UserRow>("SELECT * FROM users WHERE id = ? AND counselor_id = ? AND role = 'student' AND disabled_at IS NULL", sid, counselorId)
    if (!s) throw notFound()
    return s
  }

  app.get('/students', (c) => c.json(
    db.all<{ id: string; name: string; level: string | null; field: string | null; share: number; unread: number; last: number | null }>(
      `SELECT u.id, u.name, u.level, u.field, u.share_progress AS share,
        (SELECT COUNT(*) FROM messages m WHERE m.student_id=u.id AND m.counselor_id=? AND m.from_student=1 AND m.read_at IS NULL) AS unread,
        (SELECT MAX(created_at) FROM messages m WHERE m.student_id=u.id AND m.counselor_id=?) AS last
       FROM users u WHERE u.counselor_id=? AND u.role='student' AND u.disabled_at IS NULL ORDER BY unread DESC, last DESC, u.name`, c.var.user.id, c.var.user.id, c.var.user.id)
      .map((s) => ({ ...s, share: !!s.share, active: planOf(db, s.id) === 'pro' }))))

  app.get('/students/:id', (c) => {
    const s = student(c.var.user.id, param(c))
    const base = { id: s.id, name: s.name, level: s.level, field: s.field, share: !!s.share_progress, active: planOf(db, s.id) === 'pro' }
    if (!s.share_progress) return c.json({ ...base, data: null })
    const today = todayInTehran()
    audit(db, c.var.user.id, 'student.viewed', s.id, deps.getIp(c))
    return c.json({
      ...base,
      data: {
        report: progress(db, s.id, 30), subjects: subjectsOf(db, s.id),
        blocks: db.all<BlockRow>('SELECT * FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date, start_min', s.id, today, addDays(today, 6)).map(blockDto),
        exams: db.all('SELECT id, subject_id AS subjectId, title, date FROM exams WHERE user_id = ? AND date >= ? ORDER BY date', s.id, today),
      },
    })
  })
  app.get('/students/:id/messages', (c) => c.json(listMessages(deps, student(c.var.user.id, param(c)).id, c.var.user.id, 'counselor')))
  app.post('/students/:id/messages', async (c) => {
    const s = student(c.var.user.id, param(c)), b = await body(c, z.object({ body: text(2000, 'پیام') }))
    if (planOf(db, s.id) !== 'pro') throw forbidden()
    limiter.take(`msg:${c.var.user.id}`, 300, 3_600_000)
    sendMessage(deps, s.id, c.var.user.id, false, b.body)
    return c.json({ ok: true })
  })

  app.get('/slots', (c) => c.json(
    db.all<SlotRow & { student_name: string | null }>('SELECT s.*, u.name AS student_name FROM slots s LEFT JOIN users u ON u.id = s.student_id WHERE s.counselor_id = ? AND s.starts_at > ? ORDER BY s.starts_at LIMIT 200', c.var.user.id, Date.now() - 30 * 86_400_000)
      .map((s) => ({ ...slotDto(deps, s), studentId: s.student_id, studentName: s.student_name }))))
  app.post('/slots', async (c) => {
    const b = await body(c, z.object({ date, startMin: z.number().int().min(0).max(1425), durationMin: z.number().int().min(15).max(120) }))
    if (!isISODate(b.date)) throw badInput('تاریخ درست نیست.')
    const at = tehranToMs(b.date, b.startMin), end = at + b.durationMin * 60_000
    if (at < Date.now()) throw badInput('زمان نوبت گذشته است.')
    if (at > Date.now() + 90 * 86_400_000) throw badInput('نوبت را حداکثر برای سه ماه آینده بگذارید.')
    if (db.get('SELECT 1 AS x FROM slots WHERE counselor_id=? AND starts_at < ? AND starts_at + duration_min*60000 > ?', c.var.user.id, end, at)) throw badInput('در این زمان نوبت دیگری دارید.')
    db.run('INSERT INTO slots (id, counselor_id, starts_at, duration_min) VALUES (?,?,?,?)', crypto.randomUUID(), c.var.user.id, at, b.durationMin)
    return c.json({ ok: true })
  })
  app.patch('/slots/:id', async (c) => {
    const b = await body(c, z.object({
      meetingUrl: z.union([z.literal(''), z.url({ protocol: /^https$/, error: 'لینک جلسه باید با https شروع شود.' }).max(500)]).optional(),
      note: z.string().max(4000, 'یادداشت خیلی طولانی است.').optional(), done: z.boolean().optional(),
    }))
    const sid = param(c), s = db.get<SlotRow>('SELECT * FROM slots WHERE id=? AND counselor_id=? AND student_id IS NOT NULL', sid, c.var.user.id)
    if (!s) throw notFound()
    db.run('UPDATE slots SET meeting_url=?, note_enc=?, done_at=? WHERE id=?',
      b.meetingUrl === undefined ? s.meeting_url : b.meetingUrl || null,
      b.note === undefined ? s.note_enc : b.note.trim() ? seal(config.dataKey, b.note.trim(), sid) : null,
      b.done === undefined ? s.done_at : b.done ? Date.now() : null, sid)
    return c.json({ ok: true })
  })
  app.delete('/slots/:id', (c) => {
    if (!db.run('DELETE FROM slots WHERE id=? AND counselor_id=? AND student_id IS NULL', param(c), c.var.user.id).changes) throw badInput('نوبت رزروشده را نمی‌شود حذف کرد. با دانش‌آموز هماهنگ کنید.')
    return c.json({ ok: true })
  })
  return app
}
