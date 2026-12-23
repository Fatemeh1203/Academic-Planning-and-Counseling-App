import { PERIOD_DAYS, PLAN_RANK, type PlanId } from '../../shared/plans.ts'
import type { Db } from '../db/types.ts'

const DAY = 86_400_000
export type PaidPlan = Exclude<PlanId, 'free'>
export interface SubRow { id: string; plan_id: PaidPlan; starts_at: number; ends_at: number; value_toman: number }

export const activeSub = (db: Db, userId: string, now = Date.now()) =>
  db.all<SubRow>('SELECT * FROM subscriptions WHERE user_id = ? AND starts_at <= ? AND ends_at > ?', userId, now, now).sort((a, b) => PLAN_RANK[b.plan_id] - PLAN_RANK[a.plan_id])[0]

export const planOf = (db: Db, userId: string): PlanId => activeSub(db, userId)?.plan_id ?? 'free'

/** ارزش روزهای مصرف‌نشدهٔ پلن پایین‌تر، هنگام ارتقا از مبلغ کم می‌شود. */
function lowerPlans(db: Db, userId: string, plan: PaidPlan, now: number) {
  return db.all<SubRow>('SELECT * FROM subscriptions WHERE user_id = ? AND ends_at > ?', userId, now).filter((s) => PLAN_RANK[s.plan_id] < PLAN_RANK[plan])
}
export function quote(db: Db, userId: string, plan: PaidPlan, now = Date.now()) {
  const price = db.get<{ price_toman: number }>('SELECT price_toman FROM plans WHERE id = ?', plan)!.price_toman
  const credit = Math.floor(lowerPlans(db, userId, plan, now).reduce((a, s) => a + (s.value_toman * (s.ends_at - Math.max(now, s.starts_at))) / (s.ends_at - s.starts_at), 0))
  const amount = Math.max(1000, price - credit)
  return { price, credit: price - amount, amount }
}

/** داخل تراکنش پرداخت صدا زده می‌شود. */
export function activate(db: Db, userId: string, plan: PaidPlan, paymentId: string | null, now = Date.now()) {
  const value = db.get<{ price_toman: number }>('SELECT price_toman FROM plans WHERE id = ?', plan)!.price_toman
  for (const s of lowerPlans(db, userId, plan, now)) {
    if (s.starts_at >= now) db.run('DELETE FROM subscriptions WHERE id = ?', s.id)
    else db.run('UPDATE subscriptions SET ends_at = ? WHERE id = ?', now, s.id)
  }
  // تمدید یا خرید پلن پایین‌تر، بعد از پایان دورهٔ فعلی شروع می‌شود.
  const last = db.get<{ e: number | null }>('SELECT MAX(ends_at) AS e FROM subscriptions WHERE user_id = ? AND ends_at > ?', userId, now)?.e
  const start = last ?? now
  db.run('INSERT INTO subscriptions VALUES (?,?,?,?,?,?,?)', crypto.randomUUID(), userId, plan, start, start + PERIOD_DAYS * DAY, paymentId, value)
  if (plan === 'pro') assignCounselor(db, userId)
}

/** کم‌بارترین مشاور فعال. */
export function assignCounselor(db: Db, userId: string) {
  const c = db.get<{ id: string }>(
    `SELECT c.id FROM users c LEFT JOIN users s ON s.counselor_id = c.id
     WHERE c.role = 'counselor' AND c.disabled_at IS NULL GROUP BY c.id ORDER BY COUNT(s.id), c.created_at LIMIT 1`)
  if (c) db.run('UPDATE users SET counselor_id = ? WHERE id = ? AND counselor_id IS NULL', c.id, userId)
}
