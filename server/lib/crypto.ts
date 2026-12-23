import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'

const N = 2 ** 15, R = 8, P = 3
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))))

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${(await derive(password, salt)).toString('base64')}`
}

const DUMMY = `scrypt$${randomBytes(16).toString('base64')}$${randomBytes(32).toString('base64')}`
/** برای حساب ناموجود هم همان‌قدر زمان می‌برد تا وجود شماره از روی زمان پاسخ لو نرود. */
export async function verifyPassword(password: string, stored?: string) {
  const [, salt, key] = (stored ?? DUMMY).split('$')
  const got = await derive(password, Buffer.from(salt!, 'base64'))
  return timingSafeEqual(got, Buffer.from(key!, 'base64')) && stored !== undefined
}

export const randomToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')
export const hashCode = (key: string, value: string) => createHmac('sha256', Buffer.from(key, 'hex')).update(value).digest('hex')
export const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** AES-256-GCM؛ aad متن رمز را به صاحبش گره می‌زند تا جابه‌جا کردن ردیف‌ها بی‌اثر باشد. */
export function seal(key: string, text: string, aad: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv).setAAD(Buffer.from(aad))
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')
}
export function open(key: string, sealed: string, aad: string) {
  const b = Buffer.from(sealed, 'base64')
  const d = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), b.subarray(0, 12)).setAAD(Buffer.from(aad)).setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}
