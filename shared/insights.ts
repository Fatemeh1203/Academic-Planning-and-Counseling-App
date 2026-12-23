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
  if (past.length < 5) return [{ tone: 'info', title: 'هنوز داده کافی نیست', detail: 'چند روز بلوک‌های برنامه را تیک بزنید تا تحلیل دقیق شود.' }]

  const rate = past.filter((b) => b.done).length / past.length
  const pct = fa(Math.round(rate * 100))
  if (rate >= 0.8) out.push({ tone: 'good', title: `${pct}٪ برنامه انجام شده`, detail: 'برنامه با توان شما جور است. اگر خسته نیستید، نیم ساعت به یکی از روزها اضافه کنید.' })
  else if (rate < 0.5) out.push({ tone: 'warn', title: `فقط ${pct}٪ برنامه انجام شده`, detail: 'برنامه احتمالاً سنگین است. ساعت آزاد روزانه را کم کنید تا هفتهٔ بعد شدنی‌تر باشد.' })

  const slots = [['صبح', 0, 720], ['بعدازظهر', 720, 1080], ['شب', 1080, 1440]] as const
  const byTime = slots
    .map(([name, a, b]) => { const l = past.filter((x) => x.startMin >= a && x.startMin < b); return { name, n: l.length, r: l.filter((x) => x.done).length / (l.length || 1) } })
    .filter((x) => x.n >= 3).sort((a, b) => b.r - a.r)
  if (byTime.length > 1 && byTime[0]!.r - byTime.at(-1)!.r >= 0.25)
    out.push({ tone: 'info', title: `${byTime[0]!.name} بهتر پیش می‌روید`, detail: `درس‌های سخت را ${byTime[0]!.name} بگذارید؛ در نوبت ${byTime.at(-1)!.name} بیشتر جا می‌ماند.` })

  const minutes = (id: string) => past.filter((b) => b.subjectId === id && b.done).reduce((a, b) => a + b.durationMin, 0)
  const neglected = subjects.filter((s) => s.weight >= 4 && s.mastery <= 3 && minutes(s.id) < 60).sort((a, b) => a.mastery - b.mastery)[0]
  if (neglected) out.push({ tone: 'warn', title: `${neglected.name} عقب مانده`, detail: 'در دو هفتهٔ اخیر کمتر از یک ساعت خوانده شده، با اینکه درس مهمی برای شماست.' })

  for (const e of exams) {
    const d = daysBetween(today, e.date)
    const s = subjects.find((x) => x.id === e.subjectId)
    if (d >= 0 && d <= 7 && s && s.mastery <= 2)
      out.push({ tone: 'warn', title: `${e.title} نزدیک است`, detail: `${d ? `${fa(d)} روز مانده` : 'امروز است'} و تسلط شما بر ${s.name} کم ثبت شده. برنامه را دوباره بچینید تا سهمش بیشتر شود.` })
  }
  if (!out.length) out.push({ tone: 'info', title: 'وضعیت متعادل است', detail: 'همین روند را ادامه دهید.' })
  return out.slice(0, 4)
}
