import { Hono } from 'hono'
import { z } from 'zod'
import { PLAN_COPY, PLAN_RANK } from '../../shared/plans.ts'
import type { AppEnv, Deps } from '../context.ts'
import { AppError, badInput, notFound } from '../lib/errors.ts'
import { body } from '../lib/http.ts'
import { audit } from '../services/audit.ts'
import { requireGuardian } from '../services/auth.ts'
import { activate, quote } from '../services/subscriptions.ts'

const paidPlan = z.enum(['plus', 'pro'])
interface PaymentRow { id: string; user_id: string; plan_id: 'plus' | 'pro'; amount_toman: number; status: string; ref_id: string | null }

export function billingRoutes(deps: Deps) {
  const { db, gateway, config, limiter } = deps
  const app = new Hono<AppEnv>()

  app.get('/', (c) => {
    const u = c.var.user
    return c.json({
      quotes: { plus: quote(db, u.id, 'plus'), pro: quote(db, u.id, 'pro') },
      upcoming: db.get('SELECT plan_id AS planId, starts_at AS startsAt FROM subscriptions WHERE user_id = ? AND starts_at > ? ORDER BY starts_at LIMIT 1', u.id, Date.now()) ?? null,
      payments: db.all('SELECT id, plan_id AS planId, amount_toman AS amount, status, ref_id AS refId, created_at AS createdAt FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', u.id),
    })
  })

  app.post('/checkout', async (c) => {
    const { planId } = await body(c, z.object({ planId: paidPlan }))
    const u = c.var.user
    requireGuardian(u)
    limiter.take(`checkout:${u.id}`, 10, 3_600_000)
    if (PLAN_RANK[planId] < PLAN_RANK[c.var.plan]) throw badInput('پلن فعلی شما بالاتر است. پس از پایان آن می‌توانید پلن دیگری بگیرید.')
    // مبلغ همیشه همین‌جا و از پایگاه داده حساب می‌شود، نه از درخواست مرورگر.
    const { amount } = quote(db, u.id, planId)
    let r
    try {
      r = await gateway.request({ amountToman: amount, description: `اشتراک ۳۰ روزهٔ ${PLAN_COPY[planId].name}`, callbackUrl: `${config.origin}/pay/callback` })
    } catch (e) {
      console.error('[payment]', (e as Error).message)
      throw new AppError(502, 'gateway_failed', 'درگاه پرداخت پاسخ نداد. چند دقیقه دیگر امتحان کنید.')
    }
    db.tx(() => {
      // فقط آخرین پرداخت باز معتبر است؛ وگرنه اعتبار ارتقا دو بار مصرف می‌شد. پرداختِ تأییدنشده را درگاه برمی‌گرداند.
      db.run("UPDATE payments SET status='superseded' WHERE user_id = ? AND status = 'pending'", u.id)
      db.run("INSERT INTO payments VALUES (?,?,?,?,'pending',?,?,NULL,?,NULL)", crypto.randomUUID(), u.id, planId, amount, gateway.kind, r.authority, Date.now())
    })
    return c.json({ url: r.redirectUrl })
  })

  app.post('/verify', async (c) => {
    const b = await body(c, z.object({ authority: z.string().min(8).max(80), status: z.string().max(10) }))
    const u = c.var.user
    limiter.take(`verify:${u.id}`, 30, 3_600_000)
    const find = () => db.get<PaymentRow>('SELECT * FROM payments WHERE authority = ? AND user_id = ?', b.authority, u.id)
    const p = find()
    if (!p) throw notFound()
    const reply = (x: PaymentRow) => c.json({ status: x.status, planId: x.plan_id, refId: x.ref_id })
    if (p.status !== 'pending') return reply(p)
    // انصراف را ثبت می‌کنیم؛ ولی «موفق بودن» را هرگز از پارامتر مرورگر نمی‌پذیریم.
    if (b.status !== 'OK') { db.run("UPDATE payments SET status='failed' WHERE id=? AND status='pending'", p.id); return reply(find()!) }
    let v
    try { v = await gateway.verify({ amountToman: p.amount_toman, authority: b.authority }) }
    catch { throw new AppError(502, 'gateway_failed', 'تأیید پرداخت از درگاه گرفته نشد. همین صفحه را دوباره باز کنید.') }
    db.tx(() => {
      // شرط status مانع فعال‌سازی دوباره در درخواست‌های هم‌زمان می‌شود.
      const changed = db.run("UPDATE payments SET status=?, ref_id=?, paid_at=? WHERE id=? AND status IN ('pending','superseded')", v.ok ? 'paid' : 'failed', v.refId, v.ok ? Date.now() : null, p.id).changes
      if (changed && v.ok) { activate(db, u.id, p.plan_id, p.id); audit(db, u.id, 'payment.paid', p.id, deps.getIp(c)) }
    })
    return reply(find()!)
  })
  return app
}
