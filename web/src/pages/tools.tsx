import { useQuery } from '@tanstack/react-query'
import { Pause, Play, Plus, Square, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fa, hours, hoursShort, money, jFull, jShort, toLatinDigits } from '../../../shared/dates.ts'
import { isUniversity } from '../../../shared/catalog.ts'
import { average, neededAverage } from '../../../shared/gpa.ts'
import { Peaks, Tizpa } from '../art.tsx'
import { del, get, post } from '../api.ts'
import type { Course, Insight, Me, Report as ReportT } from '../types.ts'
import { Button, Empty, Gate, Input, Loaded, PageHead, Segmented, useAct, useNotice } from '../ui.tsx'
import { useSubjects } from './plan.tsx'

// ---------- تمرکز
interface Timer { total: number; endsAt: number | null; left: number; subjectId: string | null }
const KEY = 'focus-timer'
const load = (): Timer | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
const save = (t: Timer | null) => { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY) } catch { /* حالت خصوصی مرورگر */ } }
function chime() {
  try {
    const a = new AudioContext()
    ;[660, 880].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.15, a.currentTime + i * 0.25); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + i * 0.25 + 0.6); o.connect(g).connect(a.destination); o.start(a.currentTime + i * 0.25); o.stop(a.currentTime + i * 0.25 + 0.6) })
  } catch { /* بدون صدا هم کار می‌کند */ }
}

export function Focus() {
  const subjects = useSubjects().data ?? [], { act, busy } = useAct(), { toast } = useNotice()
  const [t, setT] = useState<Timer>(() => load() ?? { total: 50 * 60, endsAt: null, left: 50 * 60, subjectId: null }), [, tick] = useState(0)
  const left = t.endsAt ? Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) : t.left, started = left < t.total, running = !!t.endsAt
  const update = (n: Timer) => { setT(n); save(n) }
  const finish = async (seconds: number) => {
    const minutes = Math.round(seconds / 60)
    update({ ...t, endsAt: null, left: t.total })
    if (minutes < 1) return toast('کمتر از یک دقیقه ثبت نمی‌شه.')
    await act(() => post('/study/focus', { subjectId: subjects.some((s) => s.id === t.subjectId) ? t.subjectId : null, minutes }), { ok: `${fa(minutes)} دقیقه تمرکز ناب ثبت شد`, refresh: ['report'] })
  }
  useEffect(() => { if (!running) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i) }, [running])
  useEffect(() => { if (running && left === 0) { chime(); finish(t.total) } }, [running, left === 0])
  const show = fa(`${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`), R = 104, C = 2 * Math.PI * R
  useEffect(() => { if (!running) return; const old = document.title; document.title = `${show} | تمرکز`; return () => { document.title = old } }, [running, show])
  return (
    <><PageHead title="تمرکز" sub="گوشی رو بذار کنار. صفحه رو هم ببندی، زمان حساب می‌شه." />
      <section className="focus">
        {!started && <Segmented label="مدت" value={t.total} options={[[25 * 60, '۲۵'], [50 * 60, '۵۰'], [90 * 60, '۹۰']]} onChange={(total) => update({ ...t, total, left: total })} />}
        <div className="ring"><svg viewBox="0 0 230 230" aria-hidden><circle cx="115" cy="115" r={R} /><circle cx="115" cy="115" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - left / t.total)} /></svg><div role="timer"><Tizpa head mood={running ? 'think' : started ? 'sleep' : 'happy'} size={96} /><b className="num">{show}</b><span>{running ? 'حواسم بهت هست' : started ? 'یه نفس تازه کن' : 'آماده‌ای؟'}</span></div></div>
        <select aria-label="درس" value={t.subjectId ?? ''} onChange={(e) => update({ ...t, subjectId: e.target.value || null })}><option value="">بدون درس مشخص</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <div className="actions">{running ? <Button className="go" onClick={() => update({ ...t, left, endsAt: null })}><Pause />مکث</Button> : <Button className="go" onClick={() => update({ ...t, endsAt: Date.now() + left * 1000 })}><Play />{started ? 'ادامه' : 'شروع'}</Button>}
          {started && <Button busy={busy} onClick={() => finish(t.total - left)}><Square />پایان و ثبت</Button>}</div>
      </section></>
  )
}

// ---------- گزارش
export function DayChart({ days }: { days: ReportT['byDay'] }) {
  const [at, setAt] = useState<number | null>(null)
  // در بازهٔ ۹۰ روزه هر ستون یک هفته است تا ستون‌ها خوانا بمانند.
  const weekly = days.length > 31, data = weekly ? Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7)).map((w) => ({ date: w[0]!.date, planned: w.reduce((a, d) => a + d.planned, 0), done: w.reduce((a, d) => a + d.done, 0), focus: 0 })) : days
  const max = Math.max(60, ...data.map((d) => Math.max(d.planned, d.done))), cur = at === null ? null : data[at]
  return (
    <figure className="chart"><div className="legend"><span><i style={{ background: 'var(--bar)' }} />انجام‌شده</span><span><i style={{ background: 'var(--track)' }} />برنامه‌ریزی‌شده</span></div>
      <div className="tip" aria-live="polite">{cur ? `${weekly ? 'هفتهٔ ' : ''}${weekly ? jShort(cur.date) : jFull(cur.date)}: ${hours(cur.done)} از ${hours(cur.planned)}` : <small>بیشترین: {hours(max)}. با انتخاب هر ستون عددش دیده می‌شود.</small>}</div>
      <div className="plot" onMouseLeave={() => setAt(null)}>{data.map((d, i) => <button key={d.date} aria-label={`${jFull(d.date)}: ${hours(d.done)} از ${hours(d.planned)}`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}><span style={{ height: `${(d.planned / max) * 100}%` }}><i style={{ height: `${d.planned ? (d.done / d.planned) * 100 : 0}%` }} /></span></button>)}</div>
      <div className="axis"><span>{jShort(data[0]!.date)}</span><span>{jShort(data.at(-1)!.date)}</span></div>
      <details><summary>دیدن جدول</summary><div className="scroll"><table><thead><tr><th>{weekly ? 'هفتهٔ' : 'روز'}</th><th>انجام‌شده</th><th>برنامه</th></tr></thead><tbody>{data.map((d) => <tr key={d.date}><td>{jShort(d.date)}</td><td>{hours(d.done)}</td><td>{hours(d.planned)}</td></tr>)}</tbody></table></div></details></figure>
  )
}
export const SubjectMeters = ({ list }: { list: ReportT['bySubject'] }) => (
  <ul className="meters">{list.filter((s) => s.planned).map((s) => <li key={s.id}><b>{s.name}</b><span>{hoursShort(s.done)} از {hoursShort(s.planned)}</span><div className="track"><i style={{ width: `${(s.done / s.planned) * 100}%` }} /></div></li>)}</ul>
)

export function Report({ me }: { me: Me }) {
  const [days, setDays] = useState(7), { upsell } = useNotice()
  const q = useQuery({ queryKey: ['report', days], queryFn: () => get<ReportT>(`/study/report?days=${days}`) }), tips = useQuery({ queryKey: ['insights'], queryFn: () => get<Insight[]>('/study/insights'), enabled: me.ent.insights })
  return (
    <><PageHead title="تا اینجا چقدر اومدی؟"><Segmented label="بازه" value={days} options={[[7, '۷ روز'], [30, '۳۰ روز'], [90, '۹۰ روز']]} onChange={(d) => (d > me.ent.reportDays ? upsell('گزارش بلندمدت با پلن «همراه» باز می‌شه.') : setDays(d))} /></PageHead>
      <Loaded q={q}>{(r) => { const done = r.byDay.reduce((a, d) => a + d.done, 0), planned = r.byDay.reduce((a, d) => a + d.planned, 0), focus = r.byDay.reduce((a, d) => a + d.focus, 0)
        return <><section className="panel climb"><h2>{money(r.climbed)} متر صعود</h2><Peaks meters={r.climbed} /></section><div className="figures"><div><b>{hoursShort(done)}</b><span>درس خوندی</span></div><div><b>{planned ? `${fa(Math.round((done / planned) * 100))}٪` : '—'}</b><span>از برنامه رو رفتی</span></div><div><b>{hoursShort(focus)}</b><span>با تایمر تمرکز</span></div><div><b>{fa(r.streak)} روز</b><span>پشت سر هم</span></div></div>
          {planned ? <div className="cols"><section className="panel"><h2>{days > 31 ? 'هفته به هفته' : 'روز به روز'}</h2><DayChart key={days} days={r.byDay} /></section><section className="panel"><h2>به تفکیک درس</h2><SubjectMeters list={r.bySubject} /></section></div> : <Empty title="تو این بازه برنامه‌ای نداشتی" />}</> }}</Loaded>
      {me.ent.insights ? <section className="panel"><h2>پیشنهاد تیزپا برای این هفته</h2><Loaded q={tips}>{(l) => <ul className="rows">{l.map((i) => <li key={i.title}><div className="grow"><b>{i.title}</b><span>{i.detail}</span></div><span className={i.tone === 'warn' ? 'tag bad' : 'tag'}>{{ good: 'خوب', warn: 'توجه', info: 'نکته' }[i.tone]}</span></li>)}</ul>}</Loaded></section>
        : <Gate title="می‌خوای بدونی کجا وقتت هدر می‌ره؟"><p>با پلن همراه می‌بینی کدوم درس عقب مونده، چه ساعتی بهتر می‌خونی و هفتهٔ بعد چی رو عوض کنی.</p></Gate>}</>
  )
}

// ---------- معدل
const num = (s: string) => { const v = parseFloat(toLatinDigits(s).replace(/[/٫]/g, '.')); return Number.isFinite(v) ? v : null }
export function Gpa({ me }: { me: Me }) {
  const q = useQuery({ queryKey: ['courses'], queryFn: () => get<Course[]>('/study/courses') }), { act, busy } = useAct(), uni = isUniversity(me.level)
  const [f, setF] = useState({ term: '', name: '', units: '', score: '' }), [goal, setGoal] = useState({ target: '', rest: '' }), unit = uni ? 'واحد' : 'ضریب', period = uni ? 'ترم' : 'نوبت'
  const list = q.data ?? [], total = average(list), terms = [...new Set(list.map((c) => c.term))], target = num(goal.target), rest = num(goal.rest)
  const need = total.gpa !== null && target !== null && rest ? neededAverage(total.gpa, total.units, target, rest) : null
  return (
    <><PageHead title="محاسبهٔ معدل" sub={`معدل وزنی بر پایهٔ ۲۰، بر اساس ${unit} هر درس`} />
      <div className="figures"><div><b>{total.gpa === null ? '—' : fa(total.gpa)}</b><span>معدل کل</span></div><div><b>{fa(total.units)}</b><span>{unit} دارای نمره</span></div>{terms.length > 1 && <div><b>{fa(average(list.filter((c) => c.term === terms.at(-1))).gpa ?? '—')}</b><span>{terms.at(-1)}</span></div>}</div>
      <div className="cols"><section className="stack-y"><Loaded q={q}>{() => terms.length ? <>{terms.map((t) => <section className="panel" key={t}><header><h2>{t}</h2><span className="tag">معدل {fa(average(list.filter((c) => c.term === t)).gpa ?? '—')}</span></header>
        <ul className="rows">{list.filter((c) => c.term === t).map((c) => <li key={c.id}><div className="grow"><b>{c.name}</b><small>{fa(c.units)} {unit}</small></div><b className="num">{c.score === null ? 'بدون نمره' : fa(c.score)}</b><Button kind="icon" aria-label={`حذف ${c.name}`} onClick={() => act(() => del(`/study/courses/${c.id}`), { refresh: ['courses'] })}><Trash2 /></Button></li>)}</ul></section>)}</> : <Empty title="هنوز نمره‌ای نذاشتی"><p>اولین درس رو از همین فرم اضافه کن.</p></Empty>}</Loaded></section>
        <div className="stack-y"><form className="panel form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post('/study/courses', { term: f.term, name: f.name, units: num(f.units) ?? 0, score: f.score.trim() ? num(f.score) : null }), { ok: 'اضافه شد', refresh: ['courses'] })) setF({ ...f, name: '', score: '' }) }}><h2>افزودن درس</h2>
          <Input label={period} required placeholder={uni ? 'ترم ۱' : 'نوبت اول'} maxLength={40} list="terms" value={f.term} onChange={(e) => setF({ ...f, term: e.target.value })} /><datalist id="terms">{terms.map((t) => <option key={t} value={t} />)}</datalist>
          <Input label="نام درس" required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><div className="two"><Input label={unit} required inputMode="decimal" value={f.units} onChange={(e) => setF({ ...f, units: e.target.value })} /><Input label="نمره" inputMode="decimal" value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} /></div>
          <Button type="submit" kind="primary" busy={busy}><Plus />افزودن</Button></form>
          <section className="panel form"><h2>چند بگیرم تا به معدل دلخواهم برسم؟</h2><div className="two"><Input label="معدل هدف" inputMode="decimal" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} /><Input label={`${unit} باقی‌مانده`} inputMode="decimal" value={goal.rest} onChange={(e) => setGoal({ ...goal, rest: e.target.value })} /></div>
            <p>{need === null ? 'معدلی که می‌خوای و مقدار باقی‌مونده رو بنویس.' : need > 20 ? 'با این مقدار باقی‌مونده به این معدل نمی‌رسی. هدف رو یه کم پایین‌تر بیار.' : need <= 0 ? 'همین الانش بهش رسیدی!' : <>از این به بعد باید میانگین بگیری: <b>{fa(need)}</b></>}</p></section></div></div></>
  )
}
