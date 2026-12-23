import { useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { REPORT_REASONS, type ReportReason } from '../../../shared/community.ts'
import { FIELDS, LEVELS } from '../../../shared/catalog.ts'
import { addDays, fa, hours, money, todayInTehran } from '../../../shared/dates.ts'
import { PLAN_COPY, type PlanId } from '../../../shared/plans.ts'
import { del, get, patch, post, put } from '../api.ts'
import type { Block, Exam, Report, Slot, Subject } from '../types.ts'
import { Button, Empty, Field, Input, JDate, Loaded, Modal, PageHead, Select, TimeSelect, useAct, useConfig, when } from '../ui.tsx'
import { PAY_STATUS } from './account.tsx'
import { Chat } from './counsel.tsx'
import { Board, DayPick } from './plan.tsx'
import { Rich } from './lab.tsx'
import { DayChart, SubjectMeters } from './tools.tsx'

interface S { id: string; name: string; level: string | null; field: string | null; share: boolean; active: boolean }
const about = (s: S) => [LEVELS[s.level as keyof typeof LEVELS], FIELDS[s.field as keyof typeof FIELDS]].filter(Boolean).join('، ')

export function Students() {
  const q = useQuery({ queryKey: ['students'], queryFn: () => get<(S & { unread: number })[]>('/counselor/students'), refetchInterval: 30_000 })
  return <><PageHead title="دانش‌آموزان من" /><Loaded q={q}>{(l) => l.length ? <section className="panel"><ul className="rows">{l.map((s) => <li key={s.id}><div className="grow"><b>{s.name}</b><small>{about(s)}</small></div>{!s.active && <span className="tag bad">اشتراک تمام شده</span>}{s.unread > 0 && <span className="tag sun">{fa(s.unread)} پیام تازه</span>}<Link className="btn" to={`/counselor/${s.id}`}>باز کردن</Link></li>)}</ul></section> : <Empty title="هنوز دانش‌آموزی ندارید"><p>با خرید پلن مشاور، دانش‌آموز خودکار به یک مشاور فعال سپرده می‌شود.</p></Empty>}</Loaded></>
}
export function Student() {
  const { id } = useParams(), today = todayInTehran(), [day, setDay] = useState(today)
  const q = useQuery({ queryKey: ['student', id], queryFn: () => get<S & { data: null | { report: Report; subjects: Subject[]; blocks: Block[]; exams: Exam[] } }>(`/counselor/students/${id}`) })
  return <Loaded q={q}>{(s) => <><PageHead title={s.name} sub={about(s)}><Link className="btn" to="/counselor">همهٔ دانش‌آموزان</Link></PageHead>
    <div className="cols"><Chat path={`/counselor/students/${id}/messages`} mine="counselor" disabled={s.active ? undefined : 'اشتراک این دانش‌آموز تمام شده و گفت‌وگو بسته است.'} />
      {s.data ? <section className="panel"><h2>درس‌ها در ۳۰ روز</h2><SubjectMeters list={s.data.report.bySubject} />{s.data.exams.length > 0 && <><h3>امتحان‌ها</h3><ul className="rows">{s.data.exams.map((e) => <li key={e.id}><div className="grow"><b>{e.title}</b><small>{when(Date.parse(`${e.date}T08:00:00Z`)).split('،')[0]}</small></div></li>)}</ul></>}</section>
        : <section className="panel"><h2>پیشرفت نمایش داده نمی‌شود</h2><p>این دانش‌آموز اجازهٔ دیدن برنامه و گزارش را نداده است. اگر لازم است، در گفت‌وگو از او بخواهید روشنش کند.</p></section>}</div>
    {s.data && <><section className="panel"><h2>۳۰ روز اخیر</h2><DayChart days={s.data.report.byDay} /></section><section className="stack-y"><h2>هفت روز آینده</h2><DayPick from={today} value={day} onChange={setDay} /><Board from={today} blocks={s.data.blocks} subjects={s.data.subjects} shown={day} /></section></>}</>}</Loaded>
}
export function Slots() {
  const q = useQuery({ queryKey: ['slots'], queryFn: () => get<Slot[]>('/counselor/slots') }), { act, busy } = useAct(), now = Date.now()
  const [f, setF] = useState({ date: addDays(todayInTehran(), 1), startMin: 1020, durationMin: 45 }), [edit, setEdit] = useState<Slot | null>(null)
  return <><PageHead title="نوبت‌ها" sub="ساعت‌ها به وقت تهران است." /><div className="cols"><section className="panel"><Loaded q={q}>{(l) => l.length ? <ul className="rows">{l.map((s) => <li key={s.id}><div className="grow"><b>{when(s.startsAt)}</b><small>{s.booked ? `${s.studentName}: ${s.topic}` : `${hours(s.durationMin)}، ${s.startsAt < now ? 'رزرو نشد' : 'آزاد'}`}</small></div>{s.booked ? <>{s.done && <span className="tag">برگزار شد</span>}<Button onClick={() => setEdit(s)}>جزئیات</Button></> : <Button kind="icon" aria-label="حذف نوبت" onClick={() => act(() => del(`/counselor/slots/${s.id}`), { refresh: ['slots'] })}><Trash2 /></Button>}</li>)}</ul> : <Empty title="نوبتی نگذاشته‌اید" />}</Loaded></section>
    <form className="panel form" onSubmit={(e) => { e.preventDefault(); act(() => post('/counselor/slots', f), { ok: 'نوبت اضافه شد', refresh: ['slots'] }) }}><h2>نوبت تازه</h2><JDate label="تاریخ" value={f.date} onChange={(date) => setF({ ...f, date })} /><div className="two"><TimeSelect label="شروع" value={f.startMin} onChange={(startMin) => setF({ ...f, startMin })} /><Select label="مدت" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: +e.target.value })}>{[30, 45, 60, 90].map((m) => <option key={m} value={m}>{hours(m)}</option>)}</Select></div><Button type="submit" kind="primary" busy={busy}><Plus />افزودن</Button></form></div>
    {edit && <SlotEditor s={edit} onClose={() => setEdit(null)} />}</>
}
function SlotEditor({ s, onClose }: { s: Slot; onClose: () => void }) {
  const [f, setF] = useState({ meetingUrl: s.meetingUrl ?? '', note: s.note ?? '', done: s.done }), { act, busy } = useAct()
  return <Modal title={`جلسه با ${s.studentName}`} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => patch(`/counselor/slots/${s.id}`, f), { ok: 'ذخیره شد', refresh: ['slots'] })) onClose() }}><p>{when(s.startsAt)}<br />{s.topic}</p><Input label="لینک جلسهٔ آنلاین" type="url" dir="ltr" placeholder="https://" value={f.meetingUrl} onChange={(e) => setF({ ...f, meetingUrl: e.target.value })} /><Field label="یادداشت خصوصی مشاور" hint="دانش‌آموز و مدیر این متن را نمی‌بینند.">{(id) => <textarea id={id} maxLength={4000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />}</Field><label className="check"><input type="checkbox" checked={f.done} onChange={(e) => setF({ ...f, done: e.target.checked })} />جلسه برگزار شد</label><Button type="submit" kind="primary" busy={busy}>ذخیره</Button></form></Modal>
}

// ---------- مدیر
interface Stats { students: number; newStudents: number; plus: number; pro: number; revenue: number }
interface U { id: string; name: string; mobile: string; role: 'student' | 'counselor' | 'admin'; plan: PlanId; disabled: boolean; communityBanned: boolean; counselorId: string | null }
const ROLES = { student: 'دانش‌آموز/دانشجو', counselor: 'مشاور', admin: 'مدیر' }
export function AdminUsers() {
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => get<Stats>('/admin/stats') }).data, [q, setQ] = useState(''), [find, setFind] = useState(''), [edit, setEdit] = useState<U | null>(null)
  const users = useQuery({ queryKey: ['users', find], queryFn: () => get<{ users: U[]; counselors: { id: string; name: string }[] }>(`/admin/users?q=${encodeURIComponent(find)}`) })
  return <><PageHead title="کاربران" />{stats && <div className="figures"><div><b>{fa(stats.students)}</b><span>کاربر، {fa(stats.newStudents)} نفر در ۳۰ روز اخیر</span></div><div><b>{fa(stats.plus)}</b><span>پلن همراه</span></div><div><b>{fa(stats.pro)}</b><span>پلن مشاور</span></div><div><b>{money(stats.revenue)}</b><span>تومان درآمد ۳۰ روز</span></div></div>}
    <form className="actions" onSubmit={(e) => { e.preventDefault(); setFind(q) }}><input aria-label="جست‌وجو" placeholder="نام یا شمارهٔ کامل موبایل" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px', width: 'auto' }} /><Button type="submit">جست‌وجو</Button></form>
    <Loaded q={users}>{(d) => <section className="panel">{d.users.length ? <ul className="rows">{d.users.map((u) => <li key={u.id}><div className="grow"><b>{u.name}</b><small><bdi dir="ltr">{fa(u.mobile)}</bdi>، {ROLES[u.role]}{u.role === 'student' && `، پلن ${PLAN_COPY[u.plan].name}`}</small></div>{u.disabled && <span className="tag bad">غیرفعال</span>}<Button onClick={() => setEdit(u)}>مدیریت</Button></li>)}</ul> : <Empty title="کاربری پیدا نشد" />}</section>}</Loaded>
    {edit && <UserEditor u={edit} counselors={users.data?.counselors ?? []} onClose={() => setEdit(null)} />}</>
}
function UserEditor({ u, counselors, onClose }: { u: U; counselors: { id: string; name: string }[]; onClose: () => void }) {
  const [f, setF] = useState({ role: u.role, disabled: u.disabled, communityBanned: u.communityBanned, counselorId: u.counselorId }), { act, busy } = useAct()
  return <Modal title={u.name} onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => patch(`/admin/users/${u.id}`, { role: f.role, disabled: f.disabled, communityBanned: f.communityBanned, ...(f.role === 'student' && f.counselorId !== u.counselorId ? { counselorId: f.counselorId } : {}) }), { ok: 'ذخیره شد', refresh: ['users', 'stats', 'audit'] })) onClose() }}><Select label="نقش" hint="با تغییر نقش، کاربر از همهٔ دستگاه‌ها خارج می‌شود." value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as U['role'] })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>{f.role === 'student' && <Select label="مشاور" value={f.counselorId ?? ''} onChange={(e) => setF({ ...f, counselorId: e.target.value || null })}><option value="">تعیین نشده</option>{counselors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}<label className="check"><input type="checkbox" checked={f.disabled} onChange={(e) => setF({ ...f, disabled: e.target.checked })} />حساب غیرفعال باشد</label><label className="check"><input type="checkbox" checked={f.communityBanned} onChange={(e) => setF({ ...f, communityBanned: e.target.checked })} />نوشتن در کارگاه بسته باشد</label><Button type="submit" kind="primary" busy={busy}>ذخیره</Button></form></Modal>
}
export function AdminMoney() {
  const cfg = useConfig(), q = useQuery({ queryKey: ['payments'], queryFn: () => get<{ id: string; name: string | null; planId: 'plus' | 'pro'; amount: number; status: string; refId: string | null; createdAt: number }[]>('/admin/payments') })
  return <><PageHead title="قیمت و پرداخت" sub="قیمت تازه فقط روی خریدهای بعدی اثر دارد." />{cfg && <div className="two fold">{(['plus', 'pro'] as const).map((id) => <Price key={id} id={id} value={cfg.prices[id]} />)}</div>}
    <section className="panel"><h2>پرداخت‌ها</h2><Loaded q={q}>{(l) => l.length ? <div className="scroll"><table><thead><tr><th>زمان</th><th>کاربر</th><th>پلن</th><th>مبلغ (تومان)</th><th>وضعیت</th><th>کد پیگیری</th></tr></thead><tbody>{l.map((p) => <tr key={p.id}><td>{when(p.createdAt)}</td><td>{p.name ?? 'حساب حذف‌شده'}</td><td>{PLAN_COPY[p.planId].name}</td><td className="num">{money(p.amount)}</td><td>{PAY_STATUS[p.status]}</td><td className="num">{p.refId ? fa(p.refId) : '—'}</td></tr>)}</tbody></table></div> : <Empty title="پرداختی ثبت نشده" />}</Loaded></section></>
}
function Price({ id, value }: { id: 'plus' | 'pro'; value: number }) {
  const [v, setV] = useState(String(value)), { act, busy } = useAct()
  return <form className="panel form" onSubmit={(e) => { e.preventDefault(); act(() => put(`/admin/plans/${id}`, { price: +v }), { ok: 'قیمت عوض شد', refresh: ['config', 'audit'] }) }}><Input label={`پلن ${PLAN_COPY[id].name}، تومان برای ۳۰ روز`} type="number" min={1000} step={1000} required value={v} onChange={(e) => setV(e.target.value)} hint={`${money(+v || 0)} تومان`} /><Button type="submit" busy={busy}>ذخیره</Button></form>
}
const ACTIONS: Record<string, string> = { 'account.created': 'ساخت حساب', 'account.deleted': 'حذف حساب', 'login.ok': 'ورود', 'login.failed': 'ورود ناموفق', 'password.reset': 'بازیابی گذرواژه', 'password.changed': 'تغییر گذرواژه', 'guardian.confirmed': 'رضایت سرپرست', 'progress.shared': 'روشن کردن نمایش پیشرفت', 'progress.unshared': 'خاموش کردن نمایش پیشرفت', 'data.exported': 'دریافت داده‌ها', 'payment.paid': 'پرداخت موفق', 'student.viewed': 'دیدن پیشرفت دانش‌آموز', 'user.disabled': 'غیرفعال کردن', 'user.enabled': 'فعال کردن', 'user.counselor': 'تعیین مشاور', 'plan.price': 'تغییر قیمت', 'community.keep': 'رد گزارش کارگاه', 'community.remove': 'حذف نوشتهٔ کارگاه', 'community.ban': 'بستن نوشتن در کارگاه', 'community.unban': 'باز کردن نوشتن در کارگاه', 'user.role.student': 'تغییر نقش به دانش‌آموز', 'user.role.counselor': 'تغییر نقش به مشاور', 'user.role.admin': 'تغییر نقش به مدیر' }
export function AdminAudit() {
  const q = useQuery({ queryKey: ['audit'], queryFn: () => get<{ id: string; action: string; actor: string | null; target: string | null; createdAt: number }[]>('/admin/audit') })
  return <><PageHead title="رویدادهای امنیتی" sub="۱۰۰ رویداد آخر. سابقه تا یک سال نگه داشته می‌شود." /><Loaded q={q}>{(l) => l.length ? <section className="panel"><div className="scroll"><table><thead><tr><th>زمان</th><th>رویداد</th><th>انجام‌دهنده</th><th>مربوط به</th></tr></thead><tbody>{l.map((a) => <tr key={a.id}><td>{when(a.createdAt)}</td><td>{ACTIONS[a.action] ?? a.action}</td><td>{a.actor ?? '—'}</td><td>{a.target ?? '—'}</td></tr>)}</tbody></table></div></section> : <Empty title="هنوز رویدادی نیست" />}</Loaded></>
}

interface Flagged { id: string; postId: string; title: string | null; body: string; hidden: boolean; author: { nick: string; badge: string | null }; banned: boolean; count: number; reasons: ReportReason[]; at: number }
export function AdminReports() {
  const q = useQuery({ queryKey: ['reports'], queryFn: () => get<Flagged[]>('/admin/reports'), refetchInterval: 60_000 }), { act, busy } = useAct()
  const decide = (id: string, action: 'keep' | 'remove' | 'ban', ok: string) => act(() => post(`/admin/reports/${id}`, { action }), { ok, refresh: ['reports', 'lab', 'audit'] })
  return <><PageHead title="گزارش‌های کارگاه" sub="نوشته با سه گزارش از سه نفر خودکار پنهان می‌شود تا شما بررسی کنید." /><Loaded q={q}>{(l) => l.length ? <ul className="posts">{l.map((r) => <li key={r.id} className="panel"><div className="post-tags">{r.reasons.map((x) => <span key={x} className="tag bad">{REPORT_REASONS[x]}</span>)}<span>{fa(r.count)} گزارش، {when(r.at)}</span>{r.hidden && <span className="tag sun">پنهان شده</span>}</div>{r.title && <h2>{r.title}</h2>}<Rich text={r.body} /><small>نویسنده: {r.author.nick}{r.author.badge && `، ${r.author.badge}`}</small>
    <div className="actions"><Button busy={busy} onClick={() => decide(r.id, 'keep', 'نوشته ماند و گزارش بسته شد')}>مشکلی ندارد</Button><Button kind="danger" busy={busy} onClick={() => decide(r.id, 'remove', 'نوشته برداشته شد')}>برداشتن نوشته</Button>{!r.author.badge && <Button kind="danger" busy={busy} onClick={() => decide(r.id, 'ban', 'نوشته برداشته شد و نوشتن برای این کاربر بسته شد')}>برداشتن و بستن نوشتن کاربر</Button>}{!r.hidden && <Link to={`/lab/${r.postId}`}>دیدن در گفت‌وگو</Link>}</div></li>)}</ul> : <Empty title="گزارش بازی نیست" mood="happy" />}</Loaded></>
}
