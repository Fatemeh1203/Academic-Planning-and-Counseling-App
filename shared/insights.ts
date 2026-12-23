import { addDays, daysBetween, fa, type ISODate } from './dates.ts'

export interface InsightInput {
  today: ISODate
  subjects: { id: string; name: string; weight: number; mastery: number }[]
  blocks: { subjectId: string; date: ISODate; startMin: number; durationMin: number; done: boolean }[]
  exams: { subjectId: string | null; title: string; date: ISODate }[]
}
export interface Insight { tone: 'good' | 'warn' | 'info'; title: string; detail: string }

/** پیشنهادها فقط از داده‌های خود کاربر و با قاعده‌های روشن ساخته می‌شوند؛ چیزی به بیرون فرستاده نمی‌شود. */
export function buildInsights({ today, subjects, blocks, exams }: InsightInput): Insight[] {
  const out: Insight[] = []
  const past = blocks.filter((b) => b.date < today && b.date >= addDays(today, -14))
  if (past.length < 5) return [{ tone: 'info', title: 'هنوز زوده که قضاوت کنم', detail: 'چند روز ایستگاه‌هات رو تیک بزن تا بتونم دقیق بگم کجا خوبی و کجا نه.' }]

  const rate = past.filter((b) => b.done).length / past.length
  const pct = fa(Math.round(rate * 100))
  if (rate >= 0.8) out.push({ tone: 'good', title: `${pct}٪ برنامه رو انجام دادی`, detail: 'برنامه‌ات به توانت می‌خوره. اگه خسته نیستی، به یکی از روزها نیم ساعت اضافه کن.' })
  else if (rate < 0.5) out.push({ tone: 'warn', title: `${pct}٪ برنامه انجام شد؛ برنامه سنگینه`, detail: 'احتمالاً مشکل از برنامه است، نه تو. ساعت آزاد روزها رو کمتر کن تا هفتهٔ بعد شدنی بشه.' })

  const slots = [['صبح', 0, 720], ['بعدازظهر', 720, 1080], ['شب', 1080, 1440]] as const
  const byTime = slots
    .map(([name, a, b]) => { const l = past.filter((x) => x.startMin >= a && x.startMin < b); return { name, n: l.length, r: l.filter((x) => x.done).length / (l.length || 1) } })
    .filter((x) => x.n >= 3).sort((a, b) => b.r - a.r)
  if (byTime.length > 1 && byTime[0]!.r - byTime.at(-1)!.r >= 0.25)
    out.push({ tone: 'info', title: `وقت طلایی‌ات: ${byTime[0]!.name}`, detail: `درس‌های سخت رو بذار ${byTime[0]!.name}؛ ${byTime.at(-1)!.name} بیشتر جا می‌مونه.` })

  const minutes = (id: string) => past.filter((b) => b.subjectId === id && b.done).reduce((a, b) => a + b.durationMin, 0)
  const neglected = subjects.filter((s) => s.weight >= 4 && s.mastery <= 3 && minutes(s.id) < 60).sort((a, b) => a.mastery - b.mastery)[0]
  if (neglected) out.push({ tone: 'warn', title: `${neglected.name} دلش برات تنگ شده`, detail: 'درس مهمیه، ولی تو دو هفتهٔ اخیر کمتر از یک ساعت بهش رسیدی.' })

  for (const e of exams) {
    const d = daysBetween(today, e.date)
    const s = subjects.find((x) => x.id === e.subjectId)
    if (d >= 0 && d <= 7 && s && s.mastery <= 2)
      out.push({ tone: 'warn', title: `${e.title} نزدیکه`, detail: `${d ? `${fa(d)} روز مونده` : 'همین امروزه'} و تسلطت روی ${s.name} رو کم ثبت کردی. هفته رو دوباره بچین تا سهمش بیشتر بشه.` })
  }
  if (!out.length) out.push({ tone: 'info', title: 'همه‌چیز متعادله', detail: 'همین‌جوری ادامه بده.' })
  return out.slice(0, 4)
}
