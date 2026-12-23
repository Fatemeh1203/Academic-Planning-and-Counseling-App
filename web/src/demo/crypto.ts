/**
 * فقط برای پیش‌نمایش مرورگری: داده‌ها ساختگی‌اند و در حافظهٔ همان صفحه می‌مانند.
 * این‌ها رمزنگاری نیستند. نسخهٔ واقعی server/lib/crypto.ts است.
 */
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))

export const hashPassword = async (password: string) => `demo$${b64(password.normalize('NFKC'))}`
export const verifyPassword = async (password: string, stored?: string) => stored === (await hashPassword(password))
export const randomToken = () => crypto.randomUUID() + crypto.randomUUID()
export const hashToken = (token: string) => token
export const randomCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0')
export const hashCode = (_key: string, value: string) => b64(value)
export const safeEqual = (a: string, b: string) => a === b
export const seal = (_key: string, text: string, aad: string) => b64(JSON.stringify([aad, text]))
export function open(_key: string, sealed: string, aad: string) {
  const [a, text] = JSON.parse(unb64(sealed)) as [string, string]
  if (a !== aad) throw new Error('aad mismatch')
  return text
}
