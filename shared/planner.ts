import { addDays, daysBetween, weekdayIndex, type ISODate } from './dates.ts'
import type { BlockKind } from './catalog.ts'

export interface PlannerSubject { id: string; name: string; weight: number; mastery: number }
export interface PlannerExam { subjectId: string | null; date: ISODate; title: string }
export interface Busy { date: ISODate; startMin: number; durationMin: number }
export interface PlannedBlock { subjectId: string; date: ISODate; startMin: number; durationMin: number; kind: BlockKind }
export interface Allocation { subjectId: string; name: string; minutes: number; reason: string }

export interface PlannerInput {
  subjects: PlannerSubject[]
  exams: PlannerExam[]
  /** دقیقهٔ آزاد برای شنبه تا جمعه */
  availability: number[]
  dayStartMin: number
  from: ISODate
  /** برای روز شروع، زودتر از این دقیقه چیزی چیده نمی‌شود. */
  notBeforeMin?: number
  days?: number
  busy?: Busy[]
  sessionMin?: number
}

const BREAK = 10
const LONG_BREAK = 25
const DAY_END = 24 * 60

/** چند روز تا نزدیک‌ترین امتحان این درس مانده است. */
function daysToExam(id: string, exams: PlannerExam[], from: ISODate) {
  let best = Infinity
  for (const e of exams) if (e.subjectId === id) { const d = daysBetween(from, e.date); if (d >= 0 && d < best) best = d }
  return best
}

function score(s: PlannerSubject, exams: PlannerExam[], from: ISODate) {
  const d = daysToExam(s.id, exams, from)
  const examBoost = d <= 21 ? 1 + ((21 - d) / 21) * 1.5 : 1
  return s.weight * (6 - s.mastery) * examBoost
}

function reasonFor(s: PlannerSubject, exams: PlannerExam[], from: ISODate) {
  const d = daysToExam(s.id, exams, from)
  const why: string[] = []
  if (d <= 21) why.push('امتحان نزدیک است')
  if (s.mastery <= 2) why.push('تسلط هنوز کم است')
  if (s.weight >= 4) why.push('اهمیت بالایی دارد')
  if (!why.length) why.push(s.mastery >= 4 ? 'برای حفظ آمادگی' : 'سهم متعادل')
  return why.join('، ')
}

/** جای خالی روز را به بازه‌های مطالعه تقسیم می‌کند و با بلوک‌های ثابت تداخل نمی‌سازد. */
function daySlots(date: ISODate, input: PlannerInput, session: number): number[] {
  const busy = (input.busy ?? []).filter((b) => b.date === date).sort((a, b) => a.startMin - b.startMin)
  // آنچه خود کاربر چیده یا انجام داده هم جزو ظرفیت همان روز است.
  let budget = (input.availability[weekdayIndex(date)] ?? 0) - busy.reduce((a, b) => a + b.durationMin, 0)
  let t = input.dayStartMin
  if (date === input.from && input.notBeforeMin) t = Math.max(t, Math.ceil(input.notBeforeMin / 15) * 15)
  const out: number[] = []
  while (budget >= session && t + session <= DAY_END) {
    const clash = busy.find((b) => t < b.startMin + b.durationMin && t + session > b.startMin)
    if (clash) { t = Math.ceil((clash.startMin + clash.durationMin + BREAK) / 5) * 5; continue }
    out.push(t)
    budget -= session
    t += session + (out.length % 3 === 0 ? LONG_BREAK : BREAK)
  }
  return out
}

/** سهمیه‌بندی به روش بزرگ‌ترین باقیمانده؛ تا جا هست هر درس دست‌کم یک نوبت می‌گیرد. */
function quotas(subjects: PlannerSubject[], scores: Map<string, number>, total: number) {
  const ranked = [...subjects].sort((a, b) => scores.get(b.id)! - scores.get(a.id)! || a.id.localeCompare(b.id))
  const q = new Map<string, number>(ranked.map((s) => [s.id, 0]))
  if (total <= ranked.length) { ranked.slice(0, total).forEach((s) => q.set(s.id, 1)); return q }
  const rest = total - ranked.length
  const sum = ranked.reduce((a, s) => a + scores.get(s.id)!, 0)
  const exact = ranked.map((s) => ({ id: s.id, v: (scores.get(s.id)! / sum) * rest }))
  let used = 0
  for (const e of exact) { const f = Math.floor(e.v); q.set(e.id, 1 + f); used += f }
  exact.sort((a, b) => (b.v % 1) - (a.v % 1))
  for (let i = 0; i < rest - used; i++) q.set(exact[i]!.id, q.get(exact[i]!.id)! + 1)
  return q
}

export function generatePlan(input: PlannerInput): { blocks: PlannedBlock[]; allocations: Allocation[] } {
  const session = input.sessionMin ?? 50
  const days = Array.from({ length: input.days ?? 7 }, (_, i) => addDays(input.from, i))
  const slots = days.map((date) => ({ date, starts: daySlots(date, input, session) }))
  const total = slots.reduce((a, s) => a + s.starts.length, 0)
  if (!input.subjects.length || !total) return { blocks: [], allocations: [] }

  const scores = new Map(input.subjects.map((s) => [s.id, score(s, input.exams, input.from)]))
  const quota = quotas(input.subjects, scores, total)
  const left = new Map(quota)
  const seen = new Map<string, number>()
  const blocks: PlannedBlock[] = []

  let slotsLeft = total
  for (const { date, starts } of slots) {
    const today = new Map<string, number>()
    // سهم امروزِ هر درس متناسب با نوبت‌های باقی‌مانده‌اش است تا چیزی برای آخر هفته تلنبار نشود.
    const share = starts.length / slotsLeft
    const need = new Map(input.subjects.map((s) => {
      const d = daysToExam(s.id, input.exams, date)
      return [s.id, left.get(s.id)! * share + (d <= 2 ? 1 : 0) + scores.get(s.id)! / 1000]
    }))
    const maxSame = Math.max(1, Math.ceil(starts.length / 2))
    let prev: string | null = null
    for (const startMin of starts) {
      const rank = (s: PlannerSubject) => need.get(s.id)! - (today.get(s.id) ?? 0)
      const open: PlannerSubject[] = input.subjects.filter((s) => left.get(s.id)! > 0).sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id))
      // تنوع اولویت دارد: پشت سر هم نبودن، سپس بیش از نیمی از روز نبودن؛ مگر درس دیگری نمانده باشد.
      const pick = open.find((s) => s.id !== prev && (today.get(s.id) ?? 0) < maxSame) ?? open.find((s) => s.id !== prev) ?? open[0]
      if (!pick) break
      const n = seen.get(pick.id) ?? 0
      const kind: BlockKind = daysToExam(pick.id, input.exams, date) <= 2 ? 'review' : (['study', 'practice', 'review'] as const)[n % 3]!
      blocks.push({ subjectId: pick.id, date, startMin, durationMin: session, kind })
      seen.set(pick.id, n + 1)
      left.set(pick.id, left.get(pick.id)! - 1)
      today.set(pick.id, (today.get(pick.id) ?? 0) + 1)
      prev = pick.id
    }
    slotsLeft -= starts.length
  }

  const allocations = input.subjects
    .map((s) => ({ subjectId: s.id, name: s.name, minutes: (seen.get(s.id) ?? 0) * session, reason: reasonFor(s, input.exams, input.from) }))
    .sort((a, b) => b.minutes - a.minutes)
  return { blocks, allocations }
}
