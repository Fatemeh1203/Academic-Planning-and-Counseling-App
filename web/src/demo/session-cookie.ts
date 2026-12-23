import type { Context } from 'hono'

// مرورگر سرآیند کوکی را از دست جاوااسکریپت پنهان می‌کند؛ در پیش‌نمایش یک متغیر جایش را می‌گیرد.
let token: string | undefined
export const readToken = (_c: Context, _secure: boolean) => token
export const writeToken = (_c: Context, _secure: boolean, value: string, _maxAge: number) => { token = value }
export const clearToken = (_c: Context, _secure: boolean) => { token = undefined }
