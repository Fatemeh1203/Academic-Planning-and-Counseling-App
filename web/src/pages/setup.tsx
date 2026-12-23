import { Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { FIELDS, isMiddle, isUniversity, LEVELS, SUBJECT_COLORS, suggestedSubjects, type Field, type Level } from '../../../shared/catalog.ts'
import { hours, hoursShort, WEEKDAYS } from '../../../shared/dates.ts'
import { Tizpa, type Mood } from '../art.tsx'
import { patch, post } from '../api.ts'
import type { Me } from '../types.ts'
import { Brand, Button, Input, Rating, Select, TimeSelect, useAct } from '../ui.tsx'

export function LevelFields({ level, field, onChange }: { level: string; field: string; onChange: (l: Level, f: Field) => void }) {
  const options = isUniversity(level) ? ['university'] : isMiddle(level) ? ['general'] : Object.keys(FIELDS).filter((f) => f !== 'university')
  return (
    <div className="two fold">
      <Select label="مقطع" value={level} onChange={(e) => { const l = e.target.value as Level; onChange(l, isUniversity(l) ? 'university' : isMiddle(l) ? 'general' : field === 'university' || field === 'general' ? 'science' : (field as Field)) }}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      {options.length > 1 && <Select label="رشته" value={field} onChange={(e) => onChange(level as Level, e.target.value as Field)}>{options.map((k) => <option key={k} value={k}>{FIELDS[k as Field]}</option>)}</Select>}
    </div>
  )
}
export const Availability = ({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) => (
  <div className="dayhours">{WEEKDAYS.map((d, i) => (
    <label key={d}>{d}<input type="range" min={0} max={840} step={30} value={value[i]} aria-valuetext={value[i] ? hours(value[i]!) : 'بدون مطالعه'} onChange={(e) => onChange(value.map((v, k) => (k === i ? +e.target.value : v)))} /><output>{value[i] ? hoursShort(value[i]!) : 'استراحت'}</output></label>
  ))}</div>
)

const Ask = ({ mood, title, children }: { mood: Mood; title: string; children: ReactNode }) => <div className="ask"><Tizpa mood={mood} size={104} /><div className="bubble"><h1>{title}</h1><p>{children}</p></div></div>

export function Onboarding({ me }: { me: Me }) {
  const [step, setStep] = useState(0), [level, setLevel] = useState<Level>((me.level as Level) ?? 'g12'), [field, setField] = useState<Field>((me.field as Field) ?? 'science')
  const [av, setAv] = useState(me.availability), [start, setStart] = useState(me.dayStartMin), [list, setList] = useState<{ name: string; weight: number; mastery: number }[]>([]), [name, setName] = useState('')
  const { act, busy } = useAct(), nav = useNavigate(), qc = useQueryClient(), max = me.ent.maxSubjects
  const add = () => { const n = name.trim(); if (n && list.length < max) { setList([...list, { name: n, weight: 3, mastery: 3 }]); setName('') } }
  const finish = async () => {
    const r = await act(async () => {
      await patch('/me', { level, field, availability: av, dayStartMin: start })
      for (const [i, s] of list.entries()) await post('/study/subjects', { ...s, color: SUBJECT_COLORS[i % SUBJECT_COLORS.length] })
      if (list.length) await post('/study/auto-plan').catch(() => null)
      return patch<Me>('/me', { onboarded: true })
    })
    if (r) { qc.setQueryData(['me'], r); qc.invalidateQueries({ queryKey: ['subjects'] }); nav('/app/plan', { replace: true }) }
  }
  return (
    <main className="wizard"><Brand /><div className="progress" role="img" aria-label={`مرحلهٔ ${step + 1} از ۳`}>{[0, 1, 2].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
      {step === 0 && <><Ask mood="cheer" title={`سلام ${me.name}! من تیزپام. چه مقطعی درس می‌خونی؟`}>سه تا سؤال می‌پرسم و هفته‌ات رو می‌چینم.</Ask><LevelFields level={level} field={field} onChange={(l, f) => { setLevel(l); setField(f) }} />
        <div className="actions"><Button kind="primary" onClick={() => { setList(suggestedSubjects(level, field).slice(0, max).map((s) => ({ ...s, mastery: 3 }))); setStep(1) }}>ادامه</Button></div></>}
      {step === 1 && <><Ask mood="think" title="هر روز چقدر وقت آزاد داری؟">روراست باش! وقت مدرسه، دانشگاه و کلاس رو حساب نکن.</Ask><Availability value={av} onChange={setAv} /><TimeSelect label="معمولاً از چه ساعتی شروع می‌کنی؟" value={start} onChange={(v) => setStart(Math.min(v, 1320))} />
        <div className="actions"><Button kind="primary" onClick={() => setStep(2)}>ادامه</Button><Button onClick={() => setStep(0)}>قبلی</Button></div></>}
      {step === 2 && <><Ask mood="happy" title="تو هر درس چقدر قوی هستی؟">هرجا ضعیف‌تری عدد کمتری بده تا وقت بیشتری بگیره. خجالت نداره!</Ask>
        {list.map((s, i) => { const set = (p: object) => setList(list.map((x, k) => (k === i ? { ...x, ...p } : x))); return (
          <section className="panel" key={i}><header><h3>{s.name}</h3><Button kind="icon" aria-label={`حذف ${s.name}`} onClick={() => setList(list.filter((_, k) => k !== i))}><Trash2 /></Button></header>
            <div className="two fold"><Rating label="تسلط" low="ضعیف" high="قوی" value={s.mastery} onChange={(mastery) => set({ mastery })} /><Rating label="اهمیت" low="کم" high="زیاد" value={s.weight} onChange={(weight) => set({ weight })} /></div></section>) })}
        {list.length < max ? <form className="actions" onSubmit={(e) => { e.preventDefault(); add() }}><Input label="افزودن درس" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /><Button type="submit">افزودن</Button></form> : <p>تو پلن شروع تا همین تعداد درس جا می‌شه.</p>}
        <div className="actions"><Button kind="primary" busy={busy} onClick={finish}>{list.length ? 'برنامه‌ام رو بچین' : 'رفتن به برنامه'}</Button><Button onClick={() => setStep(1)}>قبلی</Button></div></>}
    </main>
  )
}
