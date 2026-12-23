import { Hono } from 'hono'
import { z } from 'zod'
import { toLatinDigits } from '../../shared/dates.ts'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { badInput, notFound } from '../lib/errors.ts'
import { body, id, mask, param } from '../lib/http.ts'
import { audit } from '../services/audit.ts'
import { planOf } from '../services/subscriptions.ts'

/** مدیر به متن گفت‌وگوها، یادداشت جلسه‌ها و شمارهٔ کامل کاربران دسترسی ندارد. */
export function adminRoutes(deps: Deps) {
  const { db } = deps
  const app = new Hono<AppEnv>()
  const n = (sql: string, ...p: number[]) => db.get<{ n: number }>(sql, ...p)!.n

  app.get('/stats', (c) => {
    const now = Date.now(), month = now - 30 * 86_400_000
    return c.json({
      students: n("SELECT COUNT(*) AS n FROM users WHERE role='student'"),
      newStudents: n("SELECT COUNT(*) AS n FROM users WHERE role='student' AND created_at > ?", month),
      plus: n("SELECT COUNT(DISTINCT user_id) AS n FROM subscriptions WHERE plan_id='plus' AND starts_at <= ? AND ends_at > ?", now, now),
      pro: n("SELECT COUNT(DISTINCT user_id) AS n FROM subscriptions WHERE plan_id='pro' AND starts_at <= ? AND ends_at > ?", now, now),
      revenue: n("SELECT COALESCE(SUM(amount_toman),0) AS n FROM payments WHERE status='paid' AND paid_at > ?", month),
    })
  })
  app.get('/users', (c) => {
    const q = toLatinDigits((c.req.query('q') ?? '').trim()).slice(0, 60)
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`
    const rows = db.all<UserRow & { counselor_name: string | null }>(
      "SELECT u.*, k.name AS counselor_name FROM users u LEFT JOIN users k ON k.id = u.counselor_id WHERE (? = '' OR u.name LIKE ? ESCAPE '\\' OR u.mobile = ?) ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'counselor' THEN 1 ELSE 2 END, u.created_at DESC LIMIT 100", q, like, q)
    return c.json({
      users: rows.map((u) => ({ id: u.id, name: u.name, mobile: mask(u.mobile), role: u.role, plan: planOf(db, u.id), disabled: !!u.disabled_at, communityBanned: !!u.community_ban_at, createdAt: u.created_at, counselorId: u.counselor_id, counselorName: u.counselor_name })),
      counselors: db.all("SELECT id, name FROM users WHERE role='counselor' AND disabled_at IS NULL ORDER BY name"),
    })
  })
  app.patch('/users/:id', async (c) => {
    const b = await body(c, z.object({ role: z.enum(['student', 'counselor', 'admin']).optional(), disabled: z.boolean().optional(), communityBanned: z.boolean().optional(), counselorId: id.nullable().optional() }))
    const uid = param(c), ip = deps.getIp(c), actor = c.var.user.id
    const u = db.get<UserRow>('SELECT * FROM users WHERE id=?', uid)
    if (!u) throw notFound()
    if (uid === actor) throw badInput('نقش و وضعیت حساب خودتان را نمی‌توانید تغییر دهید.')
    db.tx(() => {
      if (b.role && b.role !== u.role) {
        db.run('UPDATE users SET role=?, counselor_id=NULL WHERE id=?', b.role, uid)
        if (u.role === 'counselor') db.run('UPDATE users SET counselor_id=NULL WHERE counselor_id=?', uid)
        db.run('DELETE FROM sessions WHERE user_id=?', uid)
        audit(db, actor, `user.role.${b.role}`, uid, ip)
      }
      if (b.disabled !== undefined) {
        db.run('UPDATE users SET disabled_at=? WHERE id=?', b.disabled ? Date.now() : null, uid)
        if (b.disabled) db.run('DELETE FROM sessions WHERE user_id=?', uid)
        audit(db, actor, b.disabled ? 'user.disabled' : 'user.enabled', uid, ip)
      }
      if (b.communityBanned !== undefined && b.communityBanned !== !!u.community_ban_at) {
        db.run('UPDATE users SET community_ban_at=? WHERE id=?', b.communityBanned ? Date.now() : null, uid)
        audit(db, actor, b.communityBanned ? 'community.ban' : 'community.unban', uid, ip)
      }
      if (b.counselorId !== undefined) {
        if (b.counselorId && !db.get("SELECT 1 AS x FROM users WHERE id=? AND role='counselor' AND disabled_at IS NULL", b.counselorId)) throw badInput('این مشاور فعال نیست.')
        db.run("UPDATE users SET counselor_id=? WHERE id=? AND role='student'", b.counselorId, uid)
        audit(db, actor, 'user.counselor', uid, ip)
      }
    })
    return c.json({ ok: true })
  })
  app.put('/plans/:id', async (c) => {
    const plan = z.enum(['plus', 'pro']).safeParse(c.req.param('id'))
    if (!plan.success) throw notFound()
    const b = await body(c, z.object({ price: z.number().int().min(1000, 'قیمت دست‌کم ۱۰۰۰ تومان باشد.').max(100_000_000) }))
    db.run('UPDATE plans SET price_toman=? WHERE id=?', b.price, plan.data)
    audit(db, c.var.user.id, 'plan.price', `${plan.data}:${b.price}`, deps.getIp(c))
    return c.json({ ok: true })
  })
  app.get('/payments', (c) => c.json(db.all(
    'SELECT p.id, u.name, p.plan_id AS planId, p.amount_toman AS amount, p.status, p.ref_id AS refId, p.created_at AS createdAt FROM payments p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100')))
  app.get('/audit', (c) => c.json(db.all(
    'SELECT a.id, a.action, a.created_at AS createdAt, x.name AS actor, t.name AS target FROM audit_log a LEFT JOIN users x ON x.id=a.actor_id LEFT JOIN users t ON t.id=a.target ORDER BY a.created_at DESC LIMIT 100')))
  return app
}
