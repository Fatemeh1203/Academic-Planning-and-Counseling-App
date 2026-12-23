import type { Deps } from '../context.ts'
import { hashCode, randomCode, safeEqual } from '../lib/crypto.ts'
import { badInput } from '../lib/errors.ts'

export type OtpPurpose = 'signup' | 'reset' | 'login' | 'guardian'
const TTL = 3 * 60_000, MAX_ATTEMPTS = 5

export function issueOtp({ db, config, limiter }: Deps, mobile: string, purpose: OtpPurpose, ip: string, subject = '') {
  limiter.take(`otp-gap:${mobile}`, 1, 60_000)
  limiter.take(`otp-hour:${mobile}`, 5, 3_600_000)
  limiter.take(`otp-ip:${ip}`, 20, 3_600_000)
  const code = randomCode(), now = Date.now()
  db.run('UPDATE otps SET used_at = ? WHERE mobile = ? AND purpose = ? AND used_at IS NULL', now, mobile, purpose)
  db.run('INSERT INTO otps VALUES (?,?,?,?,0,?,?,NULL)', crypto.randomUUID(), mobile, purpose, hashCode(config.dataKey, `${purpose}:${mobile}:${subject}:${code}`), now, now + TTL)
  return code
}

/** کد یک‌بارمصرف است و پس از چند تلاش اشتباه می‌سوزد. */
export function consumeOtp({ db, config }: Deps, mobile: string, purpose: OtpPurpose, code: string, subject = '') {
  const bad = () => badInput('کد درست نیست یا زمانش گذشته. کد تازه بگیرید.')
  const row = db.get<{ id: string; code_hash: string; attempts: number }>(
    'SELECT id, code_hash, attempts FROM otps WHERE mobile = ? AND purpose = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1', mobile, purpose, Date.now())
  if (!row || row.attempts >= MAX_ATTEMPTS) throw bad()
  db.run('UPDATE otps SET attempts = attempts + 1 WHERE id = ?', row.id)
  if (!safeEqual(row.code_hash, hashCode(config.dataKey, `${purpose}:${mobile}:${subject}:${code}`))) throw bad()
  if (!db.run('UPDATE otps SET used_at = ? WHERE id = ? AND used_at IS NULL', Date.now(), row.id).changes) throw bad()
}
