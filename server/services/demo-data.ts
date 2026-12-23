import { addDays, tehranToMs, toJ, todayInTehran, weekStart } from '../../shared/dates.ts'
import { generatePlan } from '../../shared/planner.ts'
import type { Db } from '../db/types.ts'
import { hashPassword, seal } from '../lib/crypto.ts'
import { activate } from './subscriptions.ts'

export const DEMO_PASSWORD = 'Masir-1405'
export const DEMO_ACCOUNTS = {
  pro: '09000000001', free: '09000000002', counselor: '09000000010', admin: '09000000099',
} as const

/** دادهٔ ساختگی برای نمایش اپ. هرگز روی پایگاه دادهٔ واقعی اجرا نشود. */
export async function seedDemo(db: Db, dataKey: string) {
  if (db.get('SELECT 1 AS x FROM users LIMIT 1')) throw new Error('پایگاه داده خالی نیست.')
  const now = Date.now(), today = todayInTehran(), uid = () => crypto.randomUUID()
  const hash = await hashPassword(DEMO_PASSWORD), jy = toJ(today).jy
  const user = (mobile: string, name: string, role: string, birthYear: number | null, level: string | null, field: string | null) => {
    const id = uid()
    db.run('INSERT INTO users (id,mobile,name,password_hash,role,birth_year,birth_month,level,field,onboarded_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, mobile, name, hash, role, birthYear, birthYear ? 3 : null, level, field, now, now - 60 * 86_400_000)
    return id
  }
  user(DEMO_ACCOUNTS.admin, 'مدیر نمونه', 'admin', null, null, null)
  const counselor = user(DEMO_ACCOUNTS.counselor, 'سارا رستگار', 'counselor', null, null, null)
  const s = user(DEMO_ACCOUNTS.pro, 'نگار احمدی', 'student', jy - 17, 'g12', 'science')
  const free = user(DEMO_ACCOUNTS.free, 'امیر کاظمی', 'student', jy - 20, 'bachelor', 'university')
  db.run('UPDATE users SET guardian_mobile=?, guardian_consent_at=?, share_progress=1 WHERE id=?', '09000000003', now, s)

  const pay = uid()
  db.run("INSERT INTO payments VALUES (?,?,'pro',690000,'paid','mock',?,'402918377',?,?)", pay, s, `MOCK-${pay}`, now - 9 * 86_400_000, now - 9 * 86_400_000)
  activate(db, s, 'pro', pay, now - 9 * 86_400_000)

  const subjects = ([['زیست‌شناسی', 'zomorrod', 5, 3], ['شیمی', 'firoozeh', 5, 2], ['فیزیک', 'lajvard', 4, 2], ['ریاضی', 'saffron', 4, 3], ['ادبیات فارسی', 'anar', 2, 4], ['زبان انگلیسی', 'banafsh', 2, 4]] as const)
    .map(([name, color, weight, mastery], i) => {
      const id = uid()
      db.run('INSERT INTO subjects VALUES (?,?,?,?,?,?,?)', id, s, name, color, weight, mastery, now - 1000 + i)
      return { id, name, weight, mastery }
    })
  const exams = [{ title: 'آزمون فصل ۳ شیمی', i: 1, d: 4 }, { title: 'آزمون آزمایشی جامع', i: null, d: 11 }, { title: 'میان‌ترم فیزیک', i: 2, d: 18 }]
    .map((e) => ({ title: e.title, date: addDays(today, e.d), subjectId: e.i === null ? null : subjects[e.i]!.id }))
  for (const e of exams) db.run('INSERT INTO exams VALUES (?,?,?,?,?)', uid(), s, e.subjectId, e.title, e.date)

  const availability = [250, 250, 200, 250, 200, 300, 150]
  db.run('UPDATE users SET availability=?, day_start_min=930 WHERE id=?', JSON.stringify(availability), s)
  // چهار هفتهٔ گذشته با انجام نسبی، و از ابتدای این هفته تا هفت روز آینده.
  const start = addDays(weekStart(today), -28)
  for (let w = 0; w < 6; w++) {
    const plan = generatePlan({ subjects, exams, availability, dayStartMin: 930, from: addDays(start, w * 7) })
    plan.blocks.forEach((b, i) => {
      if (b.date > addDays(today, 6)) return
      const done = b.date < today ? (i * 7 + w * 3) % 10 < 7 : b.date === today && b.startMin === 930
      db.run("INSERT INTO blocks VALUES (?,?,?,?,?,?,?,'','auto',?)", uid(), s, b.subjectId, b.date, b.startMin, b.durationMin, b.kind, done ? now : null)
    })
  }
  for (let d = 1; d <= 27; d++) if (d % 6) db.run('INSERT INTO focus_sessions VALUES (?,?,?,?,?,?)', uid(), s, subjects[d % 6]!.id, addDays(today, -d), 50 + ((d * 37) % 4) * 25, now - d * 86_400_000)

  const say = (fromStudent: boolean, body: string, hoursAgo: number) =>
    db.run('INSERT INTO messages VALUES (?,?,?,?,?,?,?)', uid(), s, counselor, +fromStudent, seal(dataKey, body, s), now - hoursAgo * 3_600_000, hoursAgo > 3 ? now : null)
  say(false, 'سلام نگار، برنامهٔ این هفته‌ات را دیدم. شیمی را خوب جلو برده‌ای.', 27)
  say(true, 'سلام، ممنون. ولی تست‌های استوکیومتری هنوز وقتم را می‌گیرد.', 26)
  say(false, 'طبیعی است. تا آزمون فصل ۳ روزی ۱۵ تست زمان‌دار بزن و غلط‌ها را جدا بنویس. در جلسه با هم مرورشان می‌کنیم.', 25)
  say(true, 'حتماً. فهرست غلط‌ها را تا فردا آماده می‌کنم.', 2)

  const slot = (d: number, min: number, booked: boolean) => {
    const id = uid()
    db.run('INSERT INTO slots VALUES (?,?,?,?,?,?,?,?,NULL,NULL)', id, counselor, tehranToMs(addDays(today, d), min), 45, booked ? s : null, booked ? now : null, booked ? seal(dataKey, 'مرور غلط‌های شیمی و برنامهٔ هفتهٔ آزمون', id) : null, booked ? 'https://meet.example.com/negar' : null)
  }
  slot(2, 1020, true)
  for (const [d, m] of [[3, 1020], [3, 1080], [5, 960], [6, 1140]] as const) slot(d, m, false)

  ;([['ساختمان داده', 'firoozeh', 5, 2], ['ریاضی ۲', 'lajvard', 4, 3], ['مدار منطقی', 'saffron', 3, 3]] as const).forEach(([n, col, w, m], i) => db.run('INSERT INTO subjects VALUES (?,?,?,?,?,?,?)', uid(), free, n, col, w, m, now + i))
  ;([['ترم ۱', 'ریاضی ۱', 3, 15.5], ['ترم ۱', 'فیزیک ۱', 3, 14], ['ترم ۱', 'مبانی برنامه‌سازی', 3, 18.25], ['ترم ۲', 'ریاضی ۲', 3, 16], ['ترم ۲', 'برنامه‌سازی پیشرفته', 3, 19]] as const)
    .forEach(([t, n, u, g], i) => db.run('INSERT INTO courses VALUES (?,?,?,?,?,?,?)', uid(), free, t, n, u, g, now + i))
}
