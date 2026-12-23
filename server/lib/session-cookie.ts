import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

/** پیشوند __Host- نمی‌گذارد زیردامنه‌ای کوکی جعلی بنشاند. */
const name = (secure: boolean) => (secure ? '__Host-session' : 'session')
export const readToken = (c: Context, secure: boolean) => getCookie(c, name(secure))
export const writeToken = (c: Context, secure: boolean, token: string, maxAge: number) =>
  setCookie(c, name(secure), token, { httpOnly: true, secure, sameSite: 'Lax', path: '/', maxAge })
export const clearToken = (c: Context, secure: boolean) => { deleteCookie(c, name(secure), { path: '/', secure }) }
