import { Hono } from 'hono'
import { z } from 'zod'
import { BLOCK_KINDS, SUBJECT_COLORS } from '../../shared/catalog.ts'
import { addDays, daysBetween, tehranMinutesOf, todayInTehran } from '../../shared/dates.ts'
import { buildInsights } from '../../shared/insights.ts'
import { generatePlan } from '../../shared/planner.ts'
import type { AppEnv, Deps } from '../context.ts'
import { badInput, needsPlan, notFound } from '../lib/errors.ts'
import { body, date, id, optionalText, param, queryDate, text } from '../lib/http.ts'
import { blockDto, progress, subjectsOf, type BlockRow } from '../services/progress.ts'

const rating = z.number().int().min(1).max(5)
const subjectInput = z.object({ name: text(40, 'نام درس'), color: z.enum(SUBJECT_COLORS), weight: rating, mastery: rating })
const kinds = Object.keys(BLOCK_KINDS) as [keyof typeof BLOCK_KINDS, ...(keyof typeof BLOCK_KINDS)[]]
const blockInput = z.object({
  subjectId: id, date, startMin: z.number().int().min(0).max(1435), durationMin: z.number().int().min(10, 'دست‌کم ۱۰ دقیقه بذار.').max(300, 'بیشتر از ۵ ساعت پشت هم نمی‌شه.'),
  kind: z.enum(kinds), note: optionalText(200),
}).refine((b) => b.startMin + b.durationMin <= 1440, 'پایان این ایستگاه از نیمه‌شب می‌گذره.')
const examInput = z.object({ subjectId: id.nullable(), title: text(80, 'عنوان امتحان'), date })
const courseInput = z.object({ term: text(40, 'ترم'), name: text(60, 'نام درس'), units: z.number().min(0.25).max(20), score: z.number().min(0, 'نمره باید بین ۰ تا ۲۰ باشه.').max(20, 'نمره باید بین ۰ تا ۲۰ باشه.').nullable() })

export function studyRoutes(deps: Deps) {
  const { db, limiter } = deps
  const app = new Hono<AppEnv>()
  const ownSubject = (userId: string, sid: string) => {
    if (!db.get('SELECT 1 AS x FROM subjects WHERE id = ? AND user_id = ?', sid, userId)) throw badInput('این درس پیدا نشد.')
  }
  const count = (sql: string, ...p: (string | number)[]) => db.get<{ n: number }>(sql, ...p)!.n
  const autoRuns = (userId: string) => count('SELECT COUNT(*) AS n FROM auto_runs WHERE user_id = ? AND created_at > ?', userId, Date.now() - 30 * 86_400_000)

  // ---- درس‌ها
  app.get('/subjects', (c) => c.json(subjectsOf(db, c.var.user.id)))
  app.post('/subjects', async (c) => {
    const b = await body(c, subjectInput), u = c.var.user
    if (count('SELECT COUNT(*) AS n FROM subjects WHERE user_id = ?', u.id) >= c.var.ent.maxSubjects)
      throw c.var.plan === 'free' ? needsPlan('پلن شروع تا ۵ درس جا داره. با پلن «همراه» تا ۳۰ درس اضافه کن.') : badInput('تعداد درس‌ها به سقف رسیده.')
    const sid = crypto.randomUUID()
    db.run('INSERT INTO subjects VALUES (?,?,?,?,?,?,?)', sid, u.id, b.name, b.color, b.weight, b.mastery, Date.now())
    return c.json({ id: sid, ...b })
  })
  app.put('/subjects/:id', async (c) => {
    const b = await body(c, subjectInput)
    if (!db.run('UPDATE subjects SET name=?, color=?, weight=?, mastery=? WHERE id=? AND user_id=?', b.name, b.color, b.weight, b.mastery, param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })
  app.delete('/subjects/:id', (c) => {
    if (!db.run('DELETE FROM subjects WHERE id=? AND user_id=?', param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })

  // ---- برنامه
  app.get('/blocks', (c) => {
    const from = queryDate(c, 'from'), to = queryDate(c, 'to')
    if (daysBetween(from, to) < 0 || daysBetween(from, to) > 45) throw badInput('بازهٔ تاریخ درست نیست.')
    return c.json(db.all<BlockRow>('SELECT * FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date, start_min', c.var.user.id, from, to).map(blockDto))
  })
  const overlaps = (userId: string, b: { date: string; startMin: number; durationMin: number }, except = '') =>
    db.get('SELECT 1 AS x FROM blocks WHERE user_id = ? AND date = ? AND id <> ? AND start_min < ? AND start_min + duration_min > ?', userId, b.date, except, b.startMin + b.durationMin, b.startMin)
  app.post('/blocks', async (c) => {
    const b = await body(c, blockInput), u = c.var.user
    ownSubject(u.id, b.subjectId)
    if (overlaps(u.id, b)) throw badInput('این ساعت یه ایستگاه دیگه داری.')
    if (count('SELECT COUNT(*) AS n FROM blocks WHERE user_id = ? AND date = ?', u.id, b.date) >= 30) throw badInput('تو یک روز بیشتر از ۳۰ ایستگاه جا نمی‌شه.')
    const bid = crypto.randomUUID()
    db.run("INSERT INTO blocks VALUES (?,?,?,?,?,?,?,?,'manual',NULL)", bid, u.id, b.subjectId, b.date, b.startMin, b.durationMin, b.kind, b.note)
    return c.json({ id: bid })
  })
  app.put('/blocks/:id', async (c) => {
    const b = await body(c, blockInput), u = c.var.user, bid = param(c)
    ownSubject(u.id, b.subjectId)
    if (overlaps(u.id, b, bid)) throw badInput('این ساعت یه ایستگاه دیگه داری.')
    // بلوکی که کاربر ویرایش کرده دیگر خودکار نیست و برنامهٔ بعدی پاکش نمی‌کند.
    if (!db.run("UPDATE blocks SET subject_id=?, date=?, start_min=?, duration_min=?, kind=?, note=?, source='manual' WHERE id=? AND user_id=?", b.subjectId, b.date, b.startMin, b.durationMin, b.kind, b.note, bid, u.id).changes) throw notFound()
    return c.json({ ok: true })
  })
  app.post('/blocks/:id/done', async (c) => {
    const b = await body(c, z.object({ done: z.boolean() }))
    if (!db.run('UPDATE blocks SET done_at=? WHERE id=? AND user_id=?', b.done ? Date.now() : null, param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })
  app.delete('/blocks/:id', (c) => {
    if (!db.run('DELETE FROM blocks WHERE id=? AND user_id=?', param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })

  app.get('/auto-plan', (c) => {
    const limit = c.var.ent.autoPlansPerMonth
    return c.json({ remaining: limit === null ? null : Math.max(0, limit - autoRuns(c.var.user.id)) })
  })
  app.post('/auto-plan', (c) => {
    const u = c.var.user, limit = c.var.ent.autoPlansPerMonth
    limiter.take(`auto:${u.id}`, 20, 3_600_000)
    if (limit !== null && autoRuns(u.id) >= limit) throw needsPlan('چیدن خودکار این ماه رو استفاده کردی. با پلن «همراه» هر چند بار که بخوای می‌تونی بچینی.')
    const today = todayInTehran(), to = addDays(today, 6), now = tehranMinutesOf(Date.now())
    const subjects = subjectsOf(db, u.id)
    if (!subjects.length) throw badInput('اول درس‌هات رو اضافه کن.')
    // فقط بلوک‌های خودکارِ انجام‌نشده‌ای که هنوز وقتشان نرسیده جایگزین می‌شوند.
    const replaceable = "source='auto' AND done_at IS NULL AND (date > ? OR (date = ? AND start_min >= ?))"
    const busy = db.all<BlockRow>(`SELECT * FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ? AND NOT (${replaceable})`, u.id, today, to, today, today, now)
      .map((b) => ({ date: b.date, startMin: b.start_min, durationMin: b.duration_min }))
    const exams = db.all<{ subjectId: string | null; date: string; title: string }>('SELECT subject_id AS subjectId, date, title FROM exams WHERE user_id = ? AND date >= ?', u.id, today)
    const plan = generatePlan({ subjects, exams, availability: JSON.parse(u.availability), dayStartMin: u.day_start_min, from: today, notBeforeMin: now, busy })
    if (!plan.blocks.length) throw badInput('برای هفتهٔ پیش رو وقت آزادی ثبت نکردی. از بخش حساب، ساعت آزاد روزهات رو تنظیم کن.')
    db.tx(() => {
      db.run(`DELETE FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ? AND ${replaceable}`, u.id, today, to, today, today, now)
      for (const b of plan.blocks) db.run("INSERT INTO blocks VALUES (?,?,?,?,?,?,?,'','auto',NULL)", crypto.randomUUID(), u.id, b.subjectId, b.date, b.startMin, b.durationMin, b.kind)
      db.run('INSERT INTO auto_runs VALUES (?,?,?)', crypto.randomUUID(), u.id, Date.now())
    })
    return c.json({ count: plan.blocks.length, allocations: plan.allocations })
  })

  // ---- امتحان‌ها
  app.get('/exams', (c) => c.json(db.all('SELECT id, subject_id AS subjectId, title, date FROM exams WHERE user_id = ? AND date >= ? ORDER BY date', c.var.user.id, addDays(todayInTehran(), -30))))
  app.post('/exams', async (c) => {
    const b = await body(c, examInput), u = c.var.user
    if (b.subjectId) ownSubject(u.id, b.subjectId)
    if (b.date < todayInTehran()) throw badInput('این تاریخ گذشته.')
    if (count('SELECT COUNT(*) AS n FROM exams WHERE user_id = ? AND date >= ?', u.id, todayInTehran()) >= c.var.ent.maxUpcomingExams)
      throw c.var.plan === 'free' ? needsPlan('پلن شروع تا ۳ امتحان پیش رو جا داره. با پلن «همراه» بیشتر ثبت کن.') : badInput('تعداد امتحان‌ها به سقف رسیده.')
    const eid = crypto.randomUUID()
    db.run('INSERT INTO exams VALUES (?,?,?,?,?)', eid, u.id, b.subjectId, b.title, b.date)
    return c.json({ id: eid })
  })
  app.delete('/exams/:id', (c) => {
    if (!db.run('DELETE FROM exams WHERE id=? AND user_id=?', param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })

  // ---- تمرکز
  app.post('/focus', async (c) => {
    const b = await body(c, z.object({ subjectId: id.nullable(), minutes: z.number().int().min(1).max(180) })), u = c.var.user
    if (b.subjectId) ownSubject(u.id, b.subjectId)
    const today = todayInTehran()
    if (count('SELECT COALESCE(SUM(minutes),0) AS n FROM focus_sessions WHERE user_id = ? AND date = ?', u.id, today) + b.minutes > 1080) throw badInput('مجموع تمرکز امروز بیشتر از یک روز شده!')
    db.run('INSERT INTO focus_sessions VALUES (?,?,?,?,?,?)', crypto.randomUUID(), u.id, b.subjectId, today, b.minutes, Date.now())
    return c.json({ ok: true })
  })

  // ---- معدل
  app.get('/courses', (c) => c.json(db.all('SELECT id, term, name, units, score FROM courses WHERE user_id = ? ORDER BY created_at', c.var.user.id)))
  app.post('/courses', async (c) => {
    const b = await body(c, courseInput), u = c.var.user
    if (count('SELECT COUNT(*) AS n FROM courses WHERE user_id = ?', u.id) >= 300) throw badInput('تعداد درس‌ها به سقف رسیده.')
    const cid = crypto.randomUUID()
    db.run('INSERT INTO courses VALUES (?,?,?,?,?,?,?)', cid, u.id, b.term, b.name, b.units, b.score, Date.now())
    return c.json({ id: cid })
  })
  app.delete('/courses/:id', (c) => {
    if (!db.run('DELETE FROM courses WHERE id=? AND user_id=?', param(c), c.var.user.id).changes) throw notFound()
    return c.json({ ok: true })
  })

  // ---- گزارش
  app.get('/report', (c) => {
    const days = z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).safeParse(c.req.query('days') ?? '7')
    if (!days.success) throw badInput('بازهٔ گزارش درست نیست.')
    if (days.data > c.var.ent.reportDays) throw needsPlan('گزارش بلندمدت با پلن «همراه» باز می‌شه.')
    return c.json(progress(db, c.var.user.id, days.data))
  })
  app.get('/insights', (c) => {
    if (!c.var.ent.insights) throw needsPlan('پیشنهاد هفتگی با پلن «همراه» باز می‌شه.')
    const u = c.var.user, today = todayInTehran()
    return c.json(buildInsights({
      today, subjects: subjectsOf(db, u.id),
      blocks: db.all<BlockRow>('SELECT * FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ?', u.id, addDays(today, -14), today).map(blockDto),
      exams: db.all('SELECT subject_id AS subjectId, title, date FROM exams WHERE user_id = ? AND date >= ?', u.id, today),
    }))
  })
  return app
}
