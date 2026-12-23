import { createMiddleware } from 'hono/factory'
import { ageFrom } from '../../shared/dates.ts'
import { ENTITLEMENTS, type PlanId } from '../../shared/plans.ts'
import type { AppEnv, Ctx, Deps, UserRow } from '../context.ts'
import { hashToken, randomToken } from '../lib/crypto.ts'
import { AppError } from '../lib/errors.ts'
import { clearToken, readToken, writeToken } from '../lib/session-cookie.ts'
import { mask } from '../lib/http.ts'
import { activeSub, planOf } from './subscriptions.ts'

const HOUR = 3_600_000
/** نشست کارکنان کوتاه‌تر است چون به دادهٔ دیگران دسترسی دارند. */
const life = (u: UserRow) => (u.role === 'student' ? { max: 30 * 24 * HOUR, idle: 14 * 24 * HOUR } : { max: 12 * HOUR, idle: 2 * HOUR })

export function startSession(c: Ctx, { db, config }: Deps, user: UserRow) {
  const token = randomToken(), now = Date.now()
  db.run('INSERT INTO sessions VALUES (?,?,?,?,?,?,?)', hashToken(token), crypto.randomUUID(), user.id, (c.req.header('user-agent') ?? '').slice(0, 200), now, now, now + life(user).max)
  writeToken(c, config.production, token, life(user).max / 1000)
}

export const requireUser = (deps: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const { db, config } = deps
    const deny = () => { clearToken(c, config.production); return new AppError(401, 'signed_out', 'لطفاً دوباره وارد شوید.') }
    const token = readToken(c, config.production)
    if (!token) throw new AppError(401, 'signed_out', 'لطفاً وارد شوید.')
    const hash = hashToken(token), now = Date.now()
    const s = db.get<{ user_id: string; last_seen_at: number; expires_at: number }>('SELECT * FROM sessions WHERE id_hash = ?', hash)
    if (!s) throw deny()
    const user = db.get<UserRow>('SELECT * FROM users WHERE id = ?', s.user_id)
    if (!user || user.disabled_at || s.expires_at <= now || s.last_seen_at + life(user).idle <= now) {
      db.run('DELETE FROM sessions WHERE id_hash = ?', hash)
      throw deny()
    }
    if (now - s.last_seen_at > 5 * 60_000) db.run('UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?', now, hash)
    const plan = planOf(db, user.id)
    c.set('user', user); c.set('sessionHash', hash); c.set('plan', plan); c.set('ent', ENTITLEMENTS[plan])
    await next()
  })

export const isMinor = (u: UserRow) => u.birth_year !== null && u.birth_month !== null && ageFrom(u.birth_year, u.birth_month) < 18

/** کاربر زیر ۱۸ سال بدون رضایت والد نه پرداخت می‌کند و نه با مشاور در تماس است. */
export function requireGuardian(u: UserRow) {
  if (isMinor(u) && !u.guardian_consent_at) throw new AppError(403, 'needs_guardian', 'برای این کار رضایت پدر، مادر یا سرپرست لازم است. از بخش حساب آن را ثبت کنید.')
}

export function meDto(db: Deps['db'], u: UserRow) {
  const sub = activeSub(db, u.id), plan: PlanId = sub?.plan_id ?? 'free'
  const counselor = u.counselor_id ? db.get<{ name: string }>('SELECT name FROM users WHERE id = ?', u.counselor_id) : undefined
  return {
    id: u.id, name: u.name, mobile: u.mobile, role: u.role, level: u.level, field: u.field,
    availability: JSON.parse(u.availability) as number[], dayStartMin: u.day_start_min,
    onboarded: !!u.onboarded_at, minor: isMinor(u), guardianConfirmed: !!u.guardian_consent_at,
    guardianMobile: u.guardian_mobile ? mask(u.guardian_mobile) : null,
    shareProgress: !!u.share_progress, counselorName: counselor?.name ?? null,
    plan, planEndsAt: sub?.ends_at ?? null, ent: ENTITLEMENTS[plan],
  }
}
export type Me = ReturnType<typeof meDto>
