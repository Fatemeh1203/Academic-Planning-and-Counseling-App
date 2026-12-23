import { addDays, tehranToMs, toJ, todayInTehran, weekStart } from '../../shared/dates.ts'
import { nickKey, type PostKind, type Topic } from '../../shared/community.ts'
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

  // ---- کارگاه: چند گفت‌وگوی ساختگی
  const nick = (id: string, n: string) => { db.run('UPDATE users SET nick=?, nick_key=? WHERE id=?', n, nickKey(n), id); return id }
  const star = nick(s, 'ستارهٔ شمالی'), coder = nick(free, 'کدباز'), mentor = nick(counselor, 'سارا رستگار')
  const post = (author: string, topic: Topic, kind: PostKind, hoursAgo: number, title: string, body: string, votes: string[] = []) => {
    const id = uid(), at = now - hoursAgo * 3_600_000
    db.run('INSERT INTO posts (id,user_id,topic,kind,title,body,created_at,active_at) VALUES (?,?,?,?,?,?,?,?)', id, author, topic, kind, title, body, at, at)
    votes.forEach((v) => db.run('INSERT INTO votes VALUES (?,?)', v, id))
    return id
  }
  const reply = (post: string, author: string, hoursAgo: number, body: string, to: string | null = null, votes: string[] = []) => {
    const id = uid(), at = now - hoursAgo * 3_600_000
    db.run('INSERT INTO comments (id,post_id,parent_id,reply_to,user_id,body,created_at) VALUES (?,?,?,?,?,?,?)', id, post, to, to, author, body, at)
    db.run('UPDATE posts SET active_at=? WHERE id=?', at, post)
    db.run('INSERT INTO thread_seen VALUES (?,?,?) ON CONFLICT DO UPDATE SET seen_at=excluded.seen_at', author, post, at)
    votes.forEach((v) => db.run('INSERT INTO votes VALUES (?,?)', v, id))
    return id
  }
  const p1 = post(star, 'python', 'question', 30, 'چرا لیستم از دفعهٔ قبل پر مونده؟', 'یه تابع نوشتم که نمره به لیست اضافه کنه. دفعهٔ دوم که صداش می‌زنم، نمرهٔ قبلی هم هنوز توشه!\n\n```\ndef add(score, scores=[]):\n    scores.append(score)\n    return scores\n\nprint(add(18))  # [18]\nprint(add(15))  # [18, 15]\n```\n\nمگه هر بار یه لیست تازه نمی‌سازه؟', [coder, mentor])
  const a1 = reply(p1, coder, 28, 'کلاسیک‌ترین تلهٔ پایتون! مقدار پیش‌فرض فقط یک بار ساخته می‌شه، همون وقتی که تابع تعریف می‌شه. پس همهٔ صدا زدن‌ها یه لیست مشترک دارن.\n\n```\ndef add(score, scores=None):\n    if scores is None:\n        scores = []\n    scores.append(score)\n    return scores\n```', null, [star, mentor])
  reply(p1, star, 27, 'وای درست شد! یعنی این برای عدد و رشته هم پیش میاد؟', a1)
  reply(p1, coder, 3, 'نه، چون عدد و رشته رو نمی‌شه از داخل عوض کرد. فقط حواست به لیست، دیکشنری و مجموعه باشه.', a1)
  db.run('UPDATE posts SET accepted_id=? WHERE id=?', a1, p1)
  const p2 = post(coder, 'data', 'question', 20, 'مدلم روی آموزش ۹۹٪ درسته، روی آزمون ۷۱٪', 'یه درخت تصمیم با `DecisionTreeClassifier()` ساختم. روی دادهٔ آموزش عالیه ولی روی آزمون خراب می‌کنه. دادهٔ بیشتر جمع کنم یا مشکل از جای دیگه است؟', [star])
  const a2 = reply(p2, mentor, 18, 'مدل داده رو حفظ کرده، یاد نگرفته؛ بهش می‌گن بیش‌برازش. قبل از جمع کردن داده، عمق درخت رو محدود کن، مثلاً `max_depth=4`، و ببین فاصلهٔ دو عدد کم می‌شه یا نه.', null, [coder, star])
  reply(p2, star, 2, 'مثل من که جواب نمونه‌سؤال‌ها رو حفظ می‌کنم و سر امتحان گیر می‌کنم 😅', a2, [coder])
  const p3 = post(coder, 'python', 'project', 50, 'آزمون چهارگزینه‌ای خودم رو ساختم', 'سؤال‌ها رو از یه فایل متنی می‌خونه و آخرش می‌گه کدوم‌ها رو غلط زدی. قدم بعدی می‌خوام سؤال‌های غلط رو بیشتر تکرار کنه. به نظرتون از کجا شروع کنم؟', [star, mentor])
  reply(p3, star, 47, 'برای هر سؤال یه عدد نگه دار که با هر غلط زیاد بشه، بعد سؤال‌ها رو با همون عدد وزن بده. تابع `random.choices` ورودی `weights` داره.', null, [coder])
  const p4 = post(star, 'ai', 'talk', 12, 'تمرین رو از هوش مصنوعی بپرسم، چیزی یاد می‌گیرم؟', 'وقتی گیر می‌کنم سریع جواب رو می‌پرسم و بعدش حس می‌کنم هیچی یاد نگرفتم. شما چی‌کار می‌کنین؟', [coder])
  reply(p4, coder, 10, 'من قانون بیست دقیقه دارم: اول بیست دقیقه خودم، بعد فقط یه راهنمایی می‌خوام نه جواب کامل. بعدش هم بدون نگاه کردن از اول می‌نویسمش.', null, [star, mentor])
  post(coder, 'web', 'question', 6, 'صفحه‌ام راست‌به‌چپ نمی‌شه', 'متن فارسی رو با `text-align: right` راست‌چین کردم ولی نقطهٔ آخر جمله می‌ره اول خط. چی رو جا انداختم؟')
  for (const step of ['py1', 'py2', 'py3']) db.run('INSERT INTO track_steps VALUES (?,?,?)', s, step, now)
}
