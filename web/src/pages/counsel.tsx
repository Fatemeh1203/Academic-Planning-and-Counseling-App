import { useQuery } from '@tanstack/react-query'
import { Send, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PLAN_COPY } from '../../../shared/plans.ts'
import { clock, fa, hours, tehranMinutesOf } from '../../../shared/dates.ts'
import { ApiError, get, patch, post } from '../api.ts'
import type { Me, Message, Slot } from '../types.ts'
import { Button, Empty, Field, Gate, Loaded, Modal, PageHead, Switch, useAct, when } from '../ui.tsx'
import { GuardianNote } from './account.tsx'

export function Chat({ path, mine, disabled }: { path: string; mine: 'student' | 'counselor'; disabled?: string }) {
  const q = useQuery({ queryKey: ['messages', path], queryFn: () => get<Message[]>(path), refetchInterval: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status < 500) }), { act, busy } = useAct(), [text, setText] = useState(''), end = useRef<HTMLOListElement>(null)
  const count = q.data?.length ?? 0
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }) }, [count])
  const send = async () => { if (text.trim() && (await act(() => post(path, { body: text }), { refresh: ['messages'] }))) setText('') }
  return (
    <section className="chat" aria-label="گفت‌وگو"><Loaded q={q}>{(l) => <ol ref={end}>{l.length ? l.map((m) => <li key={m.id} className={m.fromStudent === (mine === 'student') ? 'me' : ''}>{m.body}<time>{when(m.createdAt)}</time></li>) : <Empty title="هنوز پیامی نیست" mood="happy"><p>گفت‌وگو با اولین پیام شروع می‌شود.</p></Empty>}</ol>}</Loaded>
      {disabled ? <p style={{ padding: 14 }}>{disabled}</p> : <form onSubmit={(e) => { e.preventDefault(); send() }}><textarea aria-label="پیام" placeholder="پیام…" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} /><Button type="submit" kind="primary" busy={busy} aria-label="ارسال"><Send style={{ transform: 'scaleX(-1)' }} /></Button></form>}</section>
  )
}

interface Hub { counselor: { name: string } | null; shareProgress: boolean; remaining: number; mine: Slot[]; open: { id: string; startsAt: number; durationMin: number }[] }
export function Counsel({ me }: { me: Me }) {
  const ready = me.ent.chat && (!me.minor || me.guardianConfirmed)
  const q = useQuery({ queryKey: ['counsel'], queryFn: () => get<Hub>('/counseling'), enabled: ready }), { act, busy } = useAct(), [pick, setPick] = useState<Hub['open'][number] | null>(null), [topic, setTopic] = useState(''), now = Date.now()
  if (!me.ent.chat) return <><PageHead title="مشاور" /><Gate title="یه آدم واقعی، کنار تو و برنامه‌ات"><ul>{PLAN_COPY.pro.features.slice(1).map((f) => <li key={f}>{f}</li>)}</ul></Gate></>
  if (!ready) return <><PageHead title="مشاور" /><GuardianNote /></>
  return (
    <Loaded q={q}>{(h) => <><PageHead title={h.counselor ? `مشاورت: ${h.counselor.name}` : 'مشاور'} sub="پیام‌هات رمزشده ذخیره می‌شه و تو پنل مدیر نشون داده نمی‌شه." />
      {!h.counselor ? <Empty title="داریم مشاورت رو تعیین می‌کنیم"><p>تعیین که شد، گفت‌وگو و نوبت‌ها همین‌جا باز می‌شه.</p></Empty> : <div className="cols"><Chat path="/counseling/messages" mine="student" />
        <div className="stack-y"><section className="panel"><h2>جلسه‌ها</h2>
          {h.mine.length ? <ul className="rows">{h.mine.map((s) => <li key={s.id}><div className="grow"><b>{when(s.startsAt)}</b><small>{s.topic}</small>{s.startsAt + s.durationMin * 60_000 > now && !s.done && (s.meetingUrl ? <a href={s.meetingUrl} target="_blank" rel="noopener noreferrer"><Video /> ورود به جلسه</a> : <small>لینک جلسه رو مشاورت می‌ذاره.</small>)}</div>{s.startsAt > now + 86_400_000 ? <Button onClick={() => act(() => post(`/counseling/slots/${s.id}/cancel`), { ok: 'جلسه لغو شد', refresh: ['counsel'] })}>لغو</Button> : <span className="tag">{s.done || s.startsAt < now ? 'برگزار شده' : 'رزرو شده'}</span>}</li>)}</ul> : <p>هنوز جلسه‌ای رزرو نکردی.</p>}
          <p><b>{fa(h.remaining)}</b> جلسه از این دوره برات مونده.</p>
          {h.remaining > 0 && (h.open.length ? <div className="slots">{h.open.map((s) => <Button key={s.id} onClick={() => setPick(s)}>{when(s.startsAt)}</Button>)}</div> : <p>فعلاً نوبت آزادی نیست. تو گفت‌وگو بنویس کی وقت داری.</p>)}</section>
          <section className="panel"><div className="actions" style={{ flexWrap: 'nowrap' }}><div style={{ flex: 1 }}><b>نمایش پیشرفت به مشاور</b><br /><small>{h.shareProgress ? 'مشاورت برنامه و گزارشت رو می‌بینه.' : 'خاموشه؛ مشاورت فقط پیام‌ها رو می‌بینه.'}</small></div><Switch label="نمایش پیشرفت به مشاور" checked={h.shareProgress} onChange={(shareProgress) => act(() => patch('/me', { shareProgress }), { refresh: ['counsel', 'me'] })} /></div></section></div></div>}
      {pick && <Modal title="رزرو جلسه" onClose={() => setPick(null)}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post(`/counseling/slots/${pick.id}/book`, { topic }), { ok: 'جلسه‌ات رزرو شد', refresh: ['counsel'] })) { setPick(null); setTopic('') } }}><p>{when(pick.startsAt)} تا {clock(tehranMinutesOf(pick.startsAt + pick.durationMin * 60_000))}، {hours(pick.durationMin)} (به وقت تهران)</p><Field label="دربارهٔ چی حرف بزنیم؟">{(id) => <textarea id={id} required maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />}</Field><Button type="submit" kind="primary" busy={busy}>رزرو</Button></form></Modal>}</>}</Loaded>
  )
}
