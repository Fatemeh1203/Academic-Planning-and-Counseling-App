import { addDays, todayInTehran } from '../../shared/dates.ts'
import type { Db } from '../db/types.ts'

export interface BlockRow { id: string; subject_id: string; date: string; start_min: number; duration_min: number; kind: string; note: string; source: string; done_at: number | null }
export const blockDto = (b: BlockRow) => ({ id: b.id, subjectId: b.subject_id, date: b.date, startMin: b.start_min, durationMin: b.duration_min, kind: b.kind, note: b.note, done: !!b.done_at, auto: b.source === 'auto' })
export interface SubjectRow { id: string; name: string; color: string; weight: number; mastery: number }
export const subjectsOf = (db: Db, userId: string) => db.all<SubjectRow>('SELECT id, name, color, weight, mastery FROM subjects WHERE user_id = ? ORDER BY created_at', userId)

/** گزارش پیشرفت؛ هم خود دانش‌آموز و هم مشاورِ مجاز همین را می‌بینند. */
export function progress(db: Db, userId: string, days: number) {
  const today = todayInTehran(), from = addDays(today, -(days - 1))
  const blocks = db.all<{ date: string; subject_id: string; duration_min: number; done_at: number | null }>('SELECT date, subject_id, duration_min, done_at FROM blocks WHERE user_id = ? AND date BETWEEN ? AND ?', userId, from, today)
  const focus = db.all<{ date: string; m: number }>('SELECT date, SUM(minutes) AS m FROM focus_sessions WHERE user_id = ? AND date BETWEEN ? AND ? GROUP BY date', userId, from, today)
  const byDay = Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i), b = blocks.filter((x) => x.date === date)
    return { date, planned: b.reduce((a, x) => a + x.duration_min, 0), done: b.filter((x) => x.done_at).reduce((a, x) => a + x.duration_min, 0), focus: focus.find((f) => f.date === date)?.m ?? 0 }
  })
  const bySubject = subjectsOf(db, userId).map((s) => ({
    id: s.id, name: s.name, color: s.color, mastery: s.mastery,
    planned: blocks.filter((b) => b.subject_id === s.id).reduce((a, b) => a + b.duration_min, 0),
    done: blocks.filter((b) => b.subject_id === s.id && b.done_at).reduce((a, b) => a + b.duration_min, 0),
  })).sort((a, b) => b.done - a.done)
  const climbed = db.get<{ m: number | null }>('SELECT SUM(duration_min) AS m FROM blocks WHERE user_id = ? AND done_at IS NOT NULL', userId)?.m ?? 0
  return { from, today, byDay, bySubject, streak: streak(db, userId, today), climbed }
}

/** روزهای پیاپی با دست‌کم یک بلوک انجام‌شده یا نوبت تمرکز. امروزِ خالی زنجیره را نمی‌شکند. */
export function streak(db: Db, userId: string, today = todayInTehran()) {
  const active = new Set(db.all<{ date: string }>(
    'SELECT date FROM blocks WHERE user_id = ? AND done_at IS NOT NULL AND date <= ? UNION SELECT date FROM focus_sessions WHERE user_id = ? AND date <= ?', userId, today, userId, today).map((r) => r.date))
  let d = active.has(today) ? today : addDays(today, -1), n = 0
  while (active.has(d)) { n++; d = addDays(d, -1) }
  return n
}
