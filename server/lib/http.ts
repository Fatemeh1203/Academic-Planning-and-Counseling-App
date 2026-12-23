import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import { isISODate, toLatinDigits } from '../../shared/dates.ts'
import type { Ctx, AppEnv, Role } from '../context.ts'
import { AppError, badInput, forbidden } from './errors.ts'

export async function body<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown
  try { raw = await c.req.json() } catch { throw badInput('درخواست خوانا نبود.') }
  const r = schema.safeParse(raw)
  if (r.success) return r.data
  const custom = r.error.issues.find((i) => /[\u0600-\u06FF]/.test(i.message))
  throw badInput(custom?.message ?? 'بعضی از مقدارها درست نیستند.')
}

export const text = (max: number, label: string) =>
  z.string().transform((s) => s.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '').trim())
    .pipe(z.string().min(1, `${label} را بنویسید.`).max(max, `${label} خیلی طولانی است.`))
export const optionalText = (max: number) => z.string().max(max, 'متن خیلی طولانی است.').transform((s) => s.trim()).default('')
export const mobile = z.string()
  .transform((s) => toLatinDigits(s).replace(/[\s-]/g, '').replace(/^(\+98|0098|98)(?=9)/, '0'))
  .pipe(z.string().regex(/^09\d{9}$/, 'شمارهٔ موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ بنویسید.'))
export const code = z.string().transform((s) => toLatinDigits(s).trim()).pipe(z.string().regex(/^\d{6}$/, 'کد شش‌رقمی را کامل بنویسید.'))
const COMMON = ['password', '12345678', '123456789', '1234567890', 'qwertyui', 'iloveyou', '11111111', '00000000', '87654321', 'qwerty123', 'password1']
export const password = z.string().min(8, 'گذرواژه دست‌کم ۸ نویسه باشد.').max(128, 'گذرواژه خیلی طولانی است.')
  .refine((p) => !COMMON.includes(toLatinDigits(p).toLowerCase()) && new Set(p).size >= 4, 'این گذرواژه به‌راحتی حدس زده می‌شود. یکی دیگر انتخاب کنید.')
export const date = z.string().refine(isISODate, 'تاریخ درست نیست.')
export const id = z.uuid()

export const requireRole = (...roles: Role[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!roles.includes(c.var.user.role)) throw forbidden()
    await next()
  })

export const param = (c: Ctx, name = 'id') => {
  const r = id.safeParse(c.req.param(name))
  if (!r.success) throw new AppError(404, 'not_found', 'موردی پیدا نشد.')
  return r.data
}
export const queryDate = (c: Ctx, name: string) => {
  const v = c.req.query(name) ?? ''
  if (!isISODate(v)) throw badInput('تاریخ درست نیست.')
  return v
}
export const mask = (m: string) => `${m.slice(0, 4)}***${m.slice(-4)}`
