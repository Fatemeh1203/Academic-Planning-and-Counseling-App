import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CalendarCheck, Check, Flame, Mountain, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { nextMilestone } from '../../../shared/climb.ts'
import { Link } from 'react-router'
import { BLOCK_KINDS, SUBJECT_COLORS, type BlockKind } from '../../../shared/catalog.ts'
import { addDays, clock, daysBetween, fa, hours, money, jFull, jShort, toJ, todayInTehran, WEEKDAYS, weekdayIndex, weekStart } from '../../../shared/dates.ts'
import { del, get, post, put } from '../api.ts'
import type { Allocation, Block, Exam, Me, Report, Subject } from '../types.ts'
import { Burst, Tizpa, Trail } from '../art.tsx'
import { Button, Empty, Input, JDate, Loaded, Modal, PageHead, Rating, Select, TimeSelect, useAct } from '../ui.tsx'

export const useSubjects = () => useQuery({ queryKey: ['subjects'], queryFn: () => get<Subject[]>('/study/subjects') })
export const useExams = () => useQuery({ queryKey: ['exams'], queryFn: () => get<Exam[]>('/study/exams') })
const useBlocks = (from: string, to: string) => useQuery({ queryKey: ['blocks', from, to], queryFn: () => get<Block[]>(`/study/blocks?from=${from}&to=${to}`), placeholderData: keepPreviousData })
const REFRESH = ['blocks', 'report', 'insights']

/** در صحنه حداکثر ۹ ایستگاه جا می‌شود؛ روزهای شلوغ‌تر از نزدیک‌ترین ایستگاه انجام‌نشده نشان داده می‌شوند. */
const inView = (list: Block[]) => { const at = list.findIndex((b) => !b.done), from = Math.max(0, Math.min((at < 0 ? list.length : at) - 3, list.length - 9)); return list.slice(from, from + 9) }

export function Today({ me }: { me: Me }) {
  const today = todayInTehran(), q = useBlocks(today, today), subjects = useSubjects().data ?? [], exams = (useExams().data ?? []).filter((e) => e.date >= today).slice(0, 4)
  const report = useQuery({ queryKey: ['report', 7], queryFn: () => get<Report>('/study/report?days=7') }).data
  const { act } = useAct(), [edit, setEdit] = useState<Partial<Block> | null>(null), [party, setParty] = useState<{ n: number; big: boolean } | null>(null)
  const blocks = q.data ?? [], done = blocks.filter((b) => b.done).reduce((a, b) => a + b.durationMin, 0), all = blocks.reduce((a, b) => a + b.durationMin, 0)
  const nameOf = (b: Block) => subjects.find((x) => x.id === b.subjectId)?.name ?? '', next = blocks.find((b) => !b.done), view = inView(blocks), climbed = report?.climbed ?? 0
  const toggle = async (b: Block) => {
    const { top, next: peak } = nextMilestone(climbed), reached = !b.done && report && top + b.durationMin >= peak.m, last = !b.done && blocks.every((x) => x.done || x.id === b.id)
    const ok = b.done ? undefined : reached ? `به ارتفاع ${peak.name} رسیدی!` : last ? 'قلهٔ امروز فتح شد!' : `آفرین! ${fa(b.durationMin)} متر رفتی بالا`
    if (await act(() => post(`/study/blocks/${b.id}/done`, { done: !b.done }), { ok, refresh: REFRESH })) setParty(b.done ? null : { n: Date.now(), big: last || !!reached })
  }
  return (
    <>
      <section className="scene today">
        <div className="today-text"><p>{jFull(today)}</p><h1>سلام {me.name}</h1>
          <p className="line">{!all ? 'امروز هنوز مسیری نداری. یه ایستگاه بذار تا راه بیفتیم.' : done >= all ? 'قلهٔ امروز فتح شد! حالا با خیال راحت استراحت کن.' : done ? `${hours(all - done)} تا قله مونده. ایستگاه بعدی: ${nameOf(next!)}` : `ایستگاه اول: ${nameOf(next!)}. فقط شروعش سخته.`}</p>
          <div className="chips"><span title="روزهای پیاپی"><Flame aria-hidden /><b>{fa(report?.streak ?? 0)}</b> روز پیاپی</span><Link to="/app/report"><Mountain aria-hidden /><b>{money(climbed)}</b> متر صعود</Link></div></div>
        <div className="today-art"><Trail stations={view.map((b) => ({ key: b.id, label: fa(blocks.indexOf(b) + 1), name: `${nameOf(b)}، ${clock(b.startMin)}`, color: subjects.find((x) => x.id === b.subjectId)?.color, done: b.done }))} onPick={(i) => toggle(view[i]!)} mood={all ? undefined : 'sleep'} />{party && <Burst key={party.n} big={party.big} />}</div>
      </section>
      <div className="cols"><section className="stack-y"><PageHeadSmall title="ایستگاه‌های امروز"><Button onClick={() => setEdit({ date: today })}><Plus />افزودن</Button></PageHeadSmall>
        <Loaded q={q}>{() => blocks.length ? <ul className="tasks">{blocks.map((b) => { const s = subjects.find((x) => x.id === b.subjectId); return (
          <li key={b.id} className={b.done ? 'task done' : b.id === next?.id ? 'task next' : 'task'} data-c={s?.color}><button className="tick" aria-pressed={b.done} aria-label={`${s?.name ?? ''} انجام شد`} onClick={() => toggle(b)}><i>{b.done && <Check />}</i></button>
            <div className="n"><b>{s?.name}</b><span>{BLOCK_KINDS[b.kind]}{b.note && `، ${b.note}`}</span></div><div className="t"><b className="num">{clock(b.startMin)}</b><span>{fa(b.durationMin)} دقیقه</span></div></li>) })}</ul>
          : <Empty title="امروز خالیه"><p>یه ایستگاه دستی بذار، یا بگو کل هفته رو برات بچینم.</p><Link className="btn primary" to="/app/plan">چیدن هفته</Link></Empty>}</Loaded></section>
        <section className="panel"><header><h2>امتحان‌های پیش رو</h2><Link to="/app/subjects">همه</Link></header>
          {exams.length ? <ul className="rows">{exams.map((e) => <ExamRow key={e.id} e={e} subjects={subjects} />)}</ul> : <p>هنوز امتحانی ثبت نکردی. تاریخش رو بذار تا برنامه از همین حالا آماده‌ات کنه.</p>}</section></div>
      {edit && <BlockEditor block={edit} subjects={subjects} onClose={() => setEdit(null)} />}
    </>
  )
}
const PageHeadSmall = ({ title, children }: { title: string; children: React.ReactNode }) => <header className="page-head"><h2>{title}</h2><div className="actions">{children}</div></header>

function ExamRow({ e, subjects, children }: { e: Exam; subjects: Subject[]; children?: React.ReactNode }) {
  const d = daysBetween(todayInTehran(), e.date)
  return <li><div className="count">{d ? fa(d) : 'امروز'}{d > 0 && <small>روز</small>}</div><div className="grow"><b>{e.title}</b><small>{jFull(e.date)}{e.subjectId && `، ${subjects.find((s) => s.id === e.subjectId)?.name ?? ''}`}</small></div>{children}</li>
}

export function Board({ from, blocks, subjects, shown, onPick, onAdd }: { from: string; blocks: Block[]; subjects: Subject[]; shown: string; onPick?: (b: Block) => void; onAdd?: (d: string) => void }) {
  const today = todayInTehran()
  return (
    <div className="board one">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => (
      <section key={d} className={`day ${d === today ? 'now' : ''} ${d === shown ? 'shown' : ''}`} aria-label={jFull(d)}><header><b>{WEEKDAYS[weekdayIndex(d)]}</b><small>{jShort(d)}</small></header>
        {blocks.filter((b) => b.date === d).map((b) => { const s = subjects.find((x) => x.id === b.subjectId); return (
          <button key={b.id} disabled={!onPick} className={b.done ? 'blk done' : 'blk'} data-c={s?.color} style={{ '--m': b.durationMin } as React.CSSProperties} onClick={() => onPick?.(b)}><b>{s?.name}</b><span className="num">{clock(b.startMin)}</span><span>{BLOCK_KINDS[b.kind]}</span>{b.done && <Check aria-label="انجام شده" />}</button>) })}
        {onAdd && <button className="add" aria-label={`افزودن ایستگاه برای ${jFull(d)}`} onClick={() => onAdd(d)}><Plus /></button>}
      </section>))}</div>
  )
}
export const DayPick = ({ from, value, onChange }: { from: string; value: string; onChange: (d: string) => void }) => (
  <div className="daypick" role="group" aria-label="انتخاب روز">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => <button key={d} aria-pressed={d === value} aria-label={jFull(d)} onClick={() => onChange(d)}><span>{['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'][weekdayIndex(d)]}</span><b>{fa(toJ(d).jd)}</b></button>)}</div>
)

export function Week() {
  const today = todayInTehran(), [from, setFrom] = useState(weekStart(today)), [day, setDay] = useState(today)
  const q = useBlocks(from, addDays(from, 6)), sq = useSubjects(), subjects = sq.data ?? [], { act, busy } = useAct()
  const [edit, setEdit] = useState<Partial<Block> | null>(null), [result, setResult] = useState<Allocation[] | null>(null)
  const auto = useQuery({ queryKey: ['auto'], queryFn: () => get<{ remaining: number | null }>('/study/auto-plan') }).data
  const move = (n: number) => { const f = addDays(from, n * 7); setFrom(f); setDay(f <= today && today <= addDays(f, 6) ? today : f) }
  const generate = async () => { const r = await act(() => post<{ allocations: Allocation[] }>('/study/auto-plan'), { refresh: [...REFRESH, 'auto'] }); if (r) setResult(r.allocations) }
  const planned = (q.data ?? []).reduce((a, b) => a + b.durationMin, 0), done = (q.data ?? []).filter((b) => b.done).reduce((a, b) => a + b.durationMin, 0)
  return (
    <>
      <PageHead title="برنامهٔ هفته" sub={planned ? `${hours(done)} از ${hours(planned)} رو رفتی` : 'این هفته هنوز خالیه. یه دکمه تا چیده شدنش مونده.'}>
        <Button kind="primary" busy={busy} onClick={generate}><CalendarCheck />چیدن ۷ روز آینده</Button></PageHead>
      {auto && auto.remaining !== null && <div className="note"><p>{auto.remaining ? `این ماه ${fa(auto.remaining)} بار دیگه می‌تونی هفته رو خودکار بچینی.` : 'چیدن خودکار این ماه رو استفاده کردی. دستی هر چقدر بخوای می‌تونی بچینی.'}</p><Link to="/app/billing">نامحدود با پلن همراه</Link></div>}
      <div className="actions"><Button kind="icon" aria-label="هفتهٔ قبل" onClick={() => move(-1)}><ChevronRight /></Button><h2>{jShort(from)} تا {jShort(addDays(from, 6))}</h2><Button kind="icon" aria-label="هفتهٔ بعد" onClick={() => move(1)}><ChevronLeft /></Button>{from !== weekStart(today) && <Button onClick={() => { setFrom(weekStart(today)); setDay(today) }}>این هفته</Button>}</div>
      {sq.data && !subjects.length ? <Empty title="اول بگو چه درس‌هایی داری"><Link className="btn primary" to="/app/subjects">افزودن درس</Link></Empty>
        : <Loaded q={q}>{(blocks) => <><DayPick from={from} value={day} onChange={setDay} /><Board from={from} blocks={blocks} subjects={subjects} shown={day} onPick={setEdit} onAdd={(date) => setEdit({ date })} /></>}</Loaded>}
      {edit && <BlockEditor block={edit} subjects={subjects} onClose={() => setEdit(null)} />}
      {result && <Modal title="هفته‌ات چیده شد!" onClose={() => setResult(null)}><div className="cheer"><Tizpa mood="cheer" size={110} /><Burst /></div><p>به چیزهایی که خودت گذاشته بودی یا انجام داده بودی دست نزدم. سهم هر درس و دلیلش:</p>
        <ul className="meters">{result.map((a) => <li key={a.subjectId}><b>{a.name}</b><span>{a.minutes ? hours(a.minutes) : 'جا نشد'}</span><div className="track"><i style={{ width: `${(a.minutes / (result[0]!.minutes || 1)) * 100}%` }} /></div><small>{a.reason}</small></li>)}</ul><Button kind="primary" onClick={() => setResult(null)}>بزن بریم</Button></Modal>}
    </>
  )
}

function BlockEditor({ block, subjects, onClose }: { block: Partial<Block>; subjects: Subject[]; onClose: () => void }) {
  const [f, setF] = useState({ subjectId: block.subjectId ?? subjects[0]?.id ?? '', date: block.date ?? todayInTehran(), startMin: block.startMin ?? 960, durationMin: block.durationMin ?? 60, kind: (block.kind ?? 'study') as BlockKind, note: block.note ?? '' })
  const { act, busy } = useAct(), set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const run = async (fn: () => Promise<unknown>, ok: string) => { if (await act(fn, { ok, refresh: REFRESH })) onClose() }
  if (!subjects.length) return <Modal title="اول یه درس بساز" onClose={onClose}><Link className="btn primary" to="/app/subjects">افزودن درس</Link></Modal>
  return (
    <Modal title={block.id ? 'ویرایش ایستگاه' : 'ایستگاه تازه'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => (block.id ? put(`/study/blocks/${block.id}`, f) : post('/study/blocks', f)), 'ذخیره شد') }}>
        {block.id && <Button kind={block.done ? undefined : 'primary'} busy={busy} onClick={() => run(() => post(`/study/blocks/${block.id}/done`, { done: !block.done }), block.done ? 'برگشت به انجام‌نشده' : `آفرین! ${fa(block.durationMin ?? 0)} متر رفتی بالا`)}><Check />{block.done ? 'برگرداندن به انجام‌نشده' : 'انجام شد'}</Button>}
        <div className="two"><Select label="درس" value={f.subjectId} onChange={(e) => set({ subjectId: e.target.value })}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Select label="نوع" value={f.kind} onChange={(e) => set({ kind: e.target.value as BlockKind })}>{Object.entries(BLOCK_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
        <JDate label="تاریخ" value={f.date} onChange={(date) => set({ date })} />
        <div className="two"><TimeSelect label="شروع" value={f.startMin} onChange={(startMin) => set({ startMin })} />
          <Select label="مدت" value={f.durationMin} onChange={(e) => set({ durationMin: +e.target.value })}>{[...new Set([25, 30, 45, 50, 60, 75, 90, 120, 150, 180, f.durationMin])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{hours(m)}</option>)}</Select></div>
        <Input label="یادداشت (اختیاری)" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        <div className="actions"><Button type="submit" kind={block.id ? undefined : 'primary'} busy={busy}>ذخیره</Button>{block.id && <Button kind="danger" busy={busy} onClick={() => run(() => del(`/study/blocks/${block.id}`), 'حذف شد')}><Trash2 />حذف</Button>}</div>
      </form></Modal>
  )
}

export function Subjects({ me }: { me: Me }) {
  const q = useSubjects(), ex = useExams(), [edit, setEdit] = useState<Partial<Subject> | null>(null), [exam, setExam] = useState(false), { act } = useAct(), today = todayInTehran()
  return (
    <><PageHead title="درس‌ها و امتحان‌ها" sub="هر چند هفته یه بار تسلطت رو به‌روز کن تا سهم درس‌ها درست بمونه." />
      <div className="cols"><section className="panel"><header><h2>درس‌ها</h2><Button onClick={() => setEdit({})}><Plus />درس تازه</Button></header>
        <Loaded q={q}>{(list) => list.length ? <ul className="rows">{list.map((s) => <li key={s.id} data-c={s.color}><i className="dot" /><div className="grow"><b>{s.name}</b><small>تسلط {fa(s.mastery)} از ۵، اهمیت {fa(s.weight)} از ۵</small></div><Button onClick={() => setEdit(s)}>ویرایش</Button></li>)}</ul> : <Empty title="هنوز درسی نداری" />}</Loaded>
        {me.plan === 'free' && <small>{fa(q.data?.length ?? 0)} از {fa(me.ent.maxSubjects)} درس پلن رایگان</small>}</section>
        <section className="panel"><header><h2>امتحان‌ها</h2><Button onClick={() => setExam(true)}><Plus />امتحان تازه</Button></header>
          <Loaded q={ex}>{(list) => { const up = list.filter((e) => e.date >= today); return up.length ? <ul className="rows">{up.map((e) => <ExamRow key={e.id} e={e} subjects={q.data ?? []}><Button kind="icon" aria-label={`حذف ${e.title}`} onClick={() => act(() => del(`/study/exams/${e.id}`), { ok: 'حذف شد', refresh: ['exams'] })}><Trash2 /></Button></ExamRow>)}</ul> : <Empty title="فعلاً امتحانی تو راه نیست" /> }}</Loaded></section></div>
      {edit && <SubjectEditor subject={edit} index={q.data?.length ?? 0} onClose={() => setEdit(null)} />}{exam && <ExamEditor subjects={q.data ?? []} onClose={() => setExam(false)} />}</>
  )
}
const COLOR_NAMES = { lajvard: 'لاجوردی', firoozeh: 'فیروزه‌ای', saffron: 'زعفرانی', anar: 'اناری', zomorrod: 'زمردی', banafsh: 'بنفش', ajori: 'آجری', sang: 'سنگی' }
function SubjectEditor({ subject, index, onClose }: { subject: Partial<Subject>; index: number; onClose: () => void }) {
  const [f, setF] = useState({ name: subject.name ?? '', color: subject.color ?? SUBJECT_COLORS[index % SUBJECT_COLORS.length]!, weight: subject.weight ?? 3, mastery: subject.mastery ?? 3 }), [sure, setSure] = useState(false)
  const { act, busy } = useAct(), set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const run = async (fn: () => Promise<unknown>, ok: string) => { if (await act(fn, { ok, refresh: ['subjects', 'exams', ...REFRESH] })) onClose() }
  return (
    <Modal title={subject.id ? 'ویرایش درس' : 'درس تازه'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); run(() => (subject.id ? put(`/study/subjects/${subject.id}`, f) : post('/study/subjects', f)), 'ذخیره شد') }}>
      <Input label="نام درس" required maxLength={40} value={f.name} onChange={(e) => set({ name: e.target.value })} />
      <Rating label="تسلط فعلی" low="ضعیف" high="قوی" value={f.mastery} onChange={(mastery) => set({ mastery })} /><Rating label="اهمیت یا ضریب" low="کم" high="زیاد" value={f.weight} onChange={(weight) => set({ weight })} />
      <fieldset><legend>رنگ</legend><div className="swatches">{SUBJECT_COLORS.map((c) => <button type="button" key={c} data-c={c} aria-pressed={c === f.color} aria-label={COLOR_NAMES[c]} onClick={() => set({ color: c })} />)}</div></fieldset>
      <div className="actions"><Button type="submit" kind="primary" busy={busy}>ذخیره</Button>{subject.id && <Button kind="danger" busy={busy} onClick={() => (sure ? run(() => del(`/study/subjects/${subject.id}`), 'حذف شد') : setSure(true))}><Trash2 />{sure ? 'ایستگاه‌هاش هم پاک می‌شه. مطمئنم' : 'حذف درس'}</Button>}</div></form></Modal>
  )
}
function ExamEditor({ subjects, onClose }: { subjects: Subject[]; onClose: () => void }) {
  const [f, setF] = useState({ title: '', subjectId: subjects[0]?.id ?? null as string | null, date: addDays(todayInTehran(), 7) }), { act, busy } = useAct()
  return (
    <Modal title="امتحان تازه" onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post('/study/exams', f), { ok: 'ثبت شد. هفته رو دوباره بچین تا سهمش بیشتر بشه', refresh: ['exams'] })) onClose() }}>
      <Input label="عنوان" required maxLength={80} placeholder="مثلاً میان‌ترم فیزیک" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <Select label="درس" value={f.subjectId ?? ''} onChange={(e) => setF({ ...f, subjectId: e.target.value || null })}><option value="">جامع / بدون درس مشخص</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      <JDate label="تاریخ" value={f.date} onChange={(date) => setF({ ...f, date })} /><Button type="submit" kind="primary" busy={busy}>ثبت امتحان</Button></form></Modal>
  )
}
