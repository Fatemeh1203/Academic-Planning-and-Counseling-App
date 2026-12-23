import { toGregorian, toJalaali, jalaaliMonthLength } from 'jalaali-js'

/** تاریخ‌ها همه‌جا به شکل «YYYY-MM-DD» میلادی و به وقت تهران ذخیره می‌شوند. */
export type ISODate = string

const DAY = 86_400_000
export const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'] as const
export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'] as const

const tehranDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })
const tehranTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const todayInTehran = (now = Date.now()): ISODate => tehranDate.format(now)
export const tehranDateOf = (ms: number): ISODate => tehranDate.format(ms)
export function tehranMinutesOf(ms: number): number {
  const [h, m] = tehranTime.format(ms).split(':').map(Number)
  return h! * 60 + m!
}

const toUTC = (d: ISODate) => Date.parse(`${d}T00:00:00Z`)
export const isISODate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toUTC(d)) && new Date(toUTC(d)).toISOString().startsWith(d)
export const addDays = (d: ISODate, n: number): ISODate => new Date(toUTC(d) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((toUTC(b) - toUTC(a)) / DAY)
/** شنبه = ۰ … جمعه = ۶ */
export const weekdayIndex = (d: ISODate) => (new Date(toUTC(d)).getUTCDay() + 1) % 7
export const weekStart = (d: ISODate): ISODate => addDays(d, -weekdayIndex(d))

export function toJ(d: ISODate) {
  const [y, m, day] = d.split('-').map(Number)
  return toJalaali(y!, m!, day!)
}
export function fromJ(jy: number, jm: number, jd: number): ISODate {
  const g = toGregorian(jy, jm, jd)
  return `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`
}
export const jMonthLength = (jy: number, jm: number) => jalaaliMonthLength(jy, jm)

/** زمان محلی تهران (بدون ساعت تابستانی از ۱۴۰۱) به میلی‌ثانیه. */
export const tehranToMs = (date: ISODate, minutes: number) => toUTC(date) + minutes * 60_000 - 210 * 60_000

const FA = '۰۱۲۳۴۵۶۷۸۹'
export const fa = (v: string | number) => String(v).replace(/\d/g, (c) => FA[+c]!)
export const toLatinDigits = (s: string) =>
  s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
export const money = (n: number) => fa(n.toLocaleString('en-US')).replace(/,/g, '٬')
export const clock = (min: number) => fa(`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`)
export function jShort(d: ISODate) {
  const j = toJ(d)
  return `${fa(j.jd)} ${MONTHS[j.jm - 1]}`
}
export const jFull = (d: ISODate) => `${WEEKDAYS[weekdayIndex(d)]} ${jShort(d)} ${fa(toJ(d).jy)}`
export function hours(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${fa(m)} دقیقه`
  return m ? `${fa(h)} ساعت و ${fa(m)} دقیقه` : `${fa(h)} ساعت`
}

/**
 * سن فقط از سال و ماه تولد حساب می‌شود تا روز دقیق تولد را نگیریم.
 * در ماه تولد هنوز سن پایین‌تر در نظر گرفته می‌شود.
 */
export function ageFrom(birthYear: number, birthMonth: number, today = todayInTehran()) {
  const j = toJ(today)
  return j.jy - birthYear - (j.jm > birthMonth ? 0 : 1)
}
/** برای عددهای درشت: ۱۶٫۷ ساعت */
export const hoursShort = (min: number) => (min < 60 ? `${fa(min)} دقیقه` : `${fa(Math.round(min / 6) / 10).replace('.', '٫')} ساعت`)
