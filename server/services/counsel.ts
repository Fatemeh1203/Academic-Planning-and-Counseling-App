import type { Deps } from '../context.ts'
import { open, seal } from '../lib/crypto.ts'

interface MsgRow { id: string; from_student: number; body_enc: string; created_at: number; read_at: number | null }
/** پیام‌ها رمزشده ذخیره می‌شوند؛ شناسهٔ دانش‌آموز در رمز گره خورده است. */
export function listMessages({ db, config }: Deps, studentId: string, counselorId: string, reader: 'student' | 'counselor') {
  db.run('UPDATE messages SET read_at = ? WHERE student_id = ? AND counselor_id = ? AND from_student = ? AND read_at IS NULL', Date.now(), studentId, counselorId, reader === 'student' ? 0 : 1)
  return db.all<MsgRow>('SELECT * FROM (SELECT * FROM messages WHERE student_id = ? AND counselor_id = ? ORDER BY created_at DESC LIMIT 200) ORDER BY created_at', studentId, counselorId)
    .map((m) => ({ id: m.id, fromStudent: !!m.from_student, body: open(config.dataKey, m.body_enc, studentId), createdAt: m.created_at, read: !!m.read_at }))
}
export function sendMessage({ db, config }: Deps, studentId: string, counselorId: string, fromStudent: boolean, text: string) {
  db.run('INSERT INTO messages VALUES (?,?,?,?,?,?,NULL)', crypto.randomUUID(), studentId, counselorId, +fromStudent, seal(config.dataKey, text, studentId), Date.now())
}

export interface SlotRow { id: string; counselor_id: string; starts_at: number; duration_min: number; student_id: string | null; booked_at: number | null; topic_enc: string | null; meeting_url: string | null; note_enc: string | null; done_at: number | null }
export const slotDto = ({ config }: Deps, s: SlotRow) => ({
  id: s.id, startsAt: s.starts_at, durationMin: s.duration_min, booked: !!s.student_id, done: !!s.done_at, meetingUrl: s.meeting_url,
  topic: s.topic_enc ? open(config.dataKey, s.topic_enc, s.id) : null, note: s.note_enc ? open(config.dataKey, s.note_enc, s.id) : null,
})
