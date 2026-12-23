import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, LogOut } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { LEVELS, type Field, type Level } from '../../../shared/catalog.ts'
import { fa, money, jShort, tehranDateOf } from '../../../shared/dates.ts'
import { PLAN_COPY, PLAN_RANK } from '../../../shared/plans.ts'
import { Burst, Tizpa } from '../art.tsx'
import { get, host, patch, post, del } from '../api.ts'
import type { Me } from '../types.ts'
import { Button, Input, Loaded, Loading, Modal, PageHead, Switch, TimeSelect, useAct, useConfig, when } from '../ui.tsx'
import { CodeInput, DemoCode } from './auth.tsx'
import { PlanCards } from './landing.tsx'
import { Availability, LevelFields } from './setup.tsx'

interface Billing { quotes: Record<'plus' | 'pro', { price: number; credit: number; amount: number }>; upcoming: { planId: 'plus' | 'pro'; startsAt: number } | null; payments: { id: string; planId: 'plus' | 'pro'; amount: number; status: string; refId: string | null; createdAt: number }[] }
export const PAY_STATUS: Record<string, string> = { paid: 'موفق', failed: 'ناموفق', pending: 'نیمه‌کاره', superseded: 'لغوشده' }

export function Billing({ me }: { me: Me }) {
  const q = useQuery({ queryKey: ['billing'], queryFn: () => get<Billing>('/billing') }), prices = useConfig()?.prices, { act, busy } = useAct(), nav = useNavigate()
  const buy = async (planId: 'plus' | 'pro') => { const r = await act(() => post<{ url: string }>('/billing/checkout', { planId })); if (r) r.url.startsWith('/') ? nav(r.url) : window.location.assign(r.url) }
  return (
    <><PageHead title="اشتراک" sub={me.planEndsAt ? `پلن ${PLAN_COPY[me.plan].name} تا ${jShort(tehranDateOf(me.planEndsAt))} فعاله و خودکار تمدید نمی‌شه.` : 'الان روی پلن رایگانی. هر وقت لازم شد، ارتقا بده.'} />
      {me.minor && !me.guardianConfirmed && <GuardianNote />}
      {q.data?.upcoming && <div className="note"><p>تمدیدت ثبت شد و پلن {PLAN_COPY[q.data.upcoming.planId].name} از {jShort(tehranDateOf(q.data.upcoming.startsAt))} شروع می‌شه.</p></div>}
      <PlanCards prices={prices} action={(id) => {
        if (id === 'free') return <span>{me.plan === 'free' ? 'پلن الان توئه' : 'همیشه باز می‌مونه'}</span>
        if (PLAN_RANK[id] < PLAN_RANK[me.plan]) return <span>پلن الانت همهٔ این‌ها رو داره</span>
        const quote = q.data?.quotes[id]
        return <div className="stack-y" style={{ gap: 8 }}>{!!quote?.credit && <small>{money(quote.credit)} تومان بابت پلن قبلی‌ات کم می‌شه</small>}<Button kind={id === 'pro' ? 'primary' : undefined} busy={busy} onClick={() => buy(id)}>{me.plan === id ? 'تمدید ۳۰ روزه' : quote ? `خرید با ${money(quote.amount)} تومان` : 'خرید'}</Button></div>
      }} />
      {!!q.data?.payments.length && <section className="panel"><h2>پرداخت‌ها</h2><div className="scroll"><table><thead><tr><th>تاریخ</th><th>پلن</th><th>مبلغ (تومان)</th><th>وضعیت</th><th>کد پیگیری</th></tr></thead><tbody>{q.data.payments.map((p) => <tr key={p.id}><td>{jShort(tehranDateOf(p.createdAt))}</td><td>{PLAN_COPY[p.planId].name}</td><td className="num">{money(p.amount)}</td><td>{PAY_STATUS[p.status]}</td><td className="num">{p.refId ? fa(p.refId) : '—'}</td></tr>)}</tbody></table></div></section>}</>
  )
}
export function MockPay() {
  const [p] = useSearchParams(), nav = useNavigate(), back = (status: string) => nav(`/pay/callback?Authority=${encodeURIComponent(p.get('Authority') ?? '')}&Status=${status}`, { replace: true })
  return <main className="pay"><span className="tag sun">درگاه آزمایشی، پولی جابه‌جا نمی‌شود</span><h1>پرداخت</h1><div className="amount">{money(+(p.get('amount') ?? 0))} تومان</div><div className="actions"><Button kind="primary" onClick={() => back('OK')}>پرداخت موفق</Button><Button onClick={() => back('NOK')}>انصراف</Button></div></main>
}
export function PayCallback() {
  const [p] = useSearchParams(), nav = useNavigate(), qc = useQueryClient(), [r, setR] = useState<{ status?: string; planId?: 'plus' | 'pro'; refId?: string | null; error?: string } | null>(null), once = useRef(false)
  const check = () => post<NonNullable<typeof r>>('/billing/verify', { authority: p.get('Authority') ?? '', status: p.get('Status') ?? '' }).then((x) => { setR(x); for (const k of ['me', 'billing', 'auto', 'insights', 'counsel']) qc.invalidateQueries({ queryKey: [k] }) }).catch((e) => setR({ error: e.message }))
  useEffect(() => { if (!once.current) { once.current = true; check() } }, [])
  if (!r) return <main className="pay"><Loading /><p>داریم پرداختت رو تأیید می‌کنیم…</p></main>
  if (r.error) return <main className="pay"><h1>تأیید نشد</h1><p>{r.error}</p><Button kind="primary" onClick={() => { setR(null); check() }}>بررسی دوباره</Button></main>
  const ok = r.status === 'paid'
  return <main className="pay"><Tizpa mood={ok ? 'cheer' : 'think'} size={150} />{ok && <Burst big />}<h1>{ok ? `پلن ${PLAN_COPY[r.planId!].name} فعال شد` : 'پرداخت انجام نشد'}</h1><p>{ok ? (r.refId ? `کد پیگیری: ${fa(r.refId)}` : 'رسید در بخش اشتراک ثبت شد.') : 'اگه مبلغی از حسابت کم شده، درگاه برش می‌گردونه.'}</p><Button kind="primary" onClick={() => nav(ok ? '/app' : '/app/billing', { replace: true })}>{ok ? 'بزن بریم' : 'برگشت به پلن‌ها'}</Button></main>
}

export function GuardianNote({ children = 'برای خرید، گفت‌وگو با مشاور و نوشتن تو کارگاه، یه بار تأیید پدر، مادر یا سرپرستت لازمه.' }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <><div className="note warn"><p>{children}</p><Button onClick={() => setOpen(true)}>ثبت رضایت</Button></div>{open && <Guardian onClose={() => setOpen(false)} />}</>
}
function Guardian({ onClose }: { onClose: () => void }) {
  const [mobile, setMobile] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState<{ demoCode?: string } | null>(null), { act, busy } = useAct()
  return <Modal title="رضایت پدر، مادر یا سرپرست" onClose={onClose}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (!sent) return void act(async () => setSent(await post('/me/guardian/request', { mobile }))); if (await act(() => post('/me/guardian/confirm', { mobile, code }), { ok: 'رضایت ثبت شد', refresh: ['me', 'lab'] })) onClose() }}>
    {sent ? <><DemoCode code={sent.demoCode} /><p>کدی رو که به گوشی‌شون رسیده وارد کن. وارد کردن کد یعنی با ساخت حساب، خرید، گفت‌وگوی تو با مشاور و نوشتن تو کارگاه عمومی با نام مستعار موافقن.</p><CodeInput value={code} onChange={setCode} /></> : <Input label="شمارهٔ موبایلشون" type="tel" required value={mobile} onChange={(e) => setMobile(e.target.value)} hint="فقط برای ثبت همین رضایت استفاده می‌شه." />}
    <Button type="submit" kind="primary" busy={busy}>{sent ? 'تأیید' : 'ارسال کد'}</Button></form></Modal>
}

interface Session { id: string; userAgent: string; lastSeenAt: number; current: boolean }
const device = (ua: string) => `${/Firefox/.test(ua) ? 'فایرفاکس' : /Edg/.test(ua) ? 'اج' : /Chrome/.test(ua) ? 'کروم' : /Safari/.test(ua) ? 'سافاری' : 'مرورگر'} روی ${/Android/.test(ua) ? 'اندروید' : /iPhone|iPad/.test(ua) ? 'آیفون یا آیپد' : /Windows/.test(ua) ? 'ویندوز' : /Mac/.test(ua) ? 'مک' : 'دستگاه دیگر'}`

export function useLogout() { const qc = useQueryClient(), nav = useNavigate(); return async () => { await post('/auth/logout').catch(() => null); qc.clear(); qc.setQueryData(['me'], null); nav('/', { replace: true }) } }

export function Account({ me }: { me: Me }) {
  const student = me.role === 'student', { act, busy } = useAct(), logout = useLogout(), qc = useQueryClient(), nav = useNavigate()
  const [f, setF] = useState({ name: me.name, level: (me.level ?? 'g12') as Level, field: (me.field ?? 'science') as Field, availability: me.availability, dayStartMin: me.dayStartMin }), [pw, setPw] = useState({ current: '', next: '' }), [gone, setGone] = useState<string | null>(null)
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<Session[]>('/me/sessions') })
  const download = async () => { const d = await act(() => get('/me/export')); if (!d) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'ham-masir-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  return (
    <><PageHead title="حساب" sub={<span className="num">{fa(me.mobile)}{me.level && `، ${LEVELS[me.level as Level]}`}</span>}><Button onClick={logout}><LogOut />خروج</Button></PageHead>
      {me.minor && !me.guardianConfirmed && <GuardianNote />}
      <div className="cols"><div className="stack-y"><form className="panel form" onSubmit={(e) => { e.preventDefault(); act(() => patch('/me', student ? f : { name: f.name }), { ok: 'ذخیره شد', refresh: ['me'] }) }}><h2>{student ? 'مشخصات و وقت آزاد' : 'مشخصات'}</h2>
        <Input label="نام" required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        {student && <><LevelFields level={f.level} field={f.field} onChange={(level, field) => setF({ ...f, level, field })} /><Availability value={f.availability} onChange={(availability) => setF({ ...f, availability })} /><TimeSelect label="شروع مطالعه در روز" value={f.dayStartMin} onChange={(v) => setF({ ...f, dayStartMin: Math.min(v, 1320) })} /></>}
        <Button type="submit" kind="primary" busy={busy}>ذخیره</Button></form></div>
        <div className="stack-y">
          {student && <section className="panel"><h2>حریم خصوصی</h2><ul className="rows"><li><div className="grow"><b>نمایش پیشرفت به مشاور</b><small>برنامه، گزارش و امتحان‌ها. هر وقت خواستی خاموشش کن.</small></div><Switch label="نمایش پیشرفت به مشاور" checked={me.shareProgress} onChange={(shareProgress) => act(() => patch('/me', { shareProgress }), { refresh: ['me', 'counsel'] })} /></li>{me.guardianConfirmed && <li><div className="grow"><b>رضایت سرپرست ثبت شده</b><small className="num" dir="ltr" style={{ textAlign: 'right' }}>{fa(me.guardianMobile ?? '')}</small></div></li>}</ul></section>}
          <section className="panel"><h2>دستگاه‌های واردشده</h2><Loaded q={sessions}>{(l) => <ul className="rows">{l.map((s) => <li key={s.id}><div className="grow"><b>{device(s.userAgent)}</b><small>{s.current ? 'همین دستگاه' : `آخرین استفاده ${when(s.lastSeenAt)}`}</small></div>{!s.current && <Button onClick={() => act(() => del(`/me/sessions/${s.id}`), { ok: 'خارج شد', refresh: ['sessions'] })}>خروج</Button>}</li>)}</ul>}</Loaded></section>
          <form className="panel form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post('/me/password', pw), { ok: 'گذرواژه عوض شد و دستگاه‌های دیگر خارج شدند', refresh: ['sessions'] })) setPw({ current: '', next: '' }) }}><h2>تغییر گذرواژه</h2><Input label="گذرواژهٔ فعلی" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /><Input label="گذرواژهٔ تازه" type="password" autoComplete="new-password" minLength={8} required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /><Button type="submit" busy={busy}>تغییر</Button></form>
          {student && <section className="panel"><h2>داده‌های من</h2><div className="actions"><Button busy={busy} disabled={!host.canDownload} onClick={download}><Download />دریافت همهٔ داده‌ها</Button><Button kind="danger" onClick={() => setGone('')}>حذف حساب</Button></div>{!host.canDownload && <small>تو این پیش‌نمایش نمی‌شه فایل گرفت.</small>}</section>}</div></div>
      {gone !== null && <Modal title="حذف همیشگی حساب" onClose={() => setGone(null)}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post('/me/delete', { password: gone }))) { qc.clear(); qc.setQueryData(['me'], null); nav('/', { replace: true }) } }}><p>برنامه، گزارش‌ها و گفت‌وگوها پاک می‌شه و برنمی‌گرده. اعتبار باقی‌موندهٔ اشتراک هم از بین می‌ره.</p><Input label="برای تأیید، گذرواژه‌ات رو بنویس" type="password" autoComplete="current-password" required value={gone} onChange={(e) => setGone(e.target.value)} /><div className="actions"><Button type="submit" kind="danger" busy={busy}>حسابم رو پاک کن</Button><Button onClick={() => setGone(null)}>انصراف</Button></div></form></Modal>}</>
  )
}
