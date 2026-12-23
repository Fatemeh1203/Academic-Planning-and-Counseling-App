import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { fa, MONTHS, toJ, todayInTehran } from '../../../shared/dates.ts'
import { Trail } from '../art.tsx'
import { host, post } from '../api.ts'
import type { Me } from '../types.ts'
import { Brand, Button, Input, Select, useAct, useConfig } from '../ui.tsx'

const STOPS = ['lajvard', 'firoozeh', 'anar', 'saffron', 'banafsh'].map((color, i) => ({ key: i, label: fa(i + 1), name: '', color, done: i < 3 }))
const Frame = ({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) => (
  <div className="auth"><section><div className="box"><Link to="/" className="brand"><Brand /></Link><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children}</div></section>
    <aside className="scene"><h2>قله رو یک‌جا نمی‌رن. ایستگاه به ایستگاه می‌رن.</h2><div className="aside-art" aria-hidden><Trail stations={STOPS} /></div></aside></div>
)
export const DemoCode = ({ code }: { code?: string }) => code ? <div className="note warn"><p>نسخهٔ آزمایشیه و پیامک نمی‌ره. کدت اینه: <b className="num">{fa(code)}</b></p></div> : null
export const CodeInput = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <Input label="کد پیامک‌شده" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={value} onChange={(e) => onChange(e.target.value)} />
/** تب تازه تا فرم نیمه‌پر از دست نرود. */
const tab = () => (host.embedded ? undefined : '_blank')
const submit = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn() }

function useEnter() {
  const qc = useQueryClient(), nav = useNavigate()
  return (me: Me) => { qc.clear(); qc.setQueryData(['me'], me); nav('/app', { replace: true }) }
}

export const DEMO = [['09000000001', 'دانش‌آموز، پلن مشاور'], ['09000000002', 'دانشجو، پلن رایگان'], ['09000000010', 'مشاور'], ['09000000099', 'مدیر']] as const

export function Login() {
  const [mobile, setMobile] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [step, setStep] = useState<{ demoCode?: string } | null>(null)
  const { act, busy } = useAct(), enter = useEnter(), demo = useConfig()?.demo
  const go = () => act(async () => {
    const r = await post<Me & { needsCode?: boolean; demoCode?: string }>('/auth/login', { mobile, password, ...(step ? { code } : {}) })
    if (r.needsCode) setStep(r); else enter(r)
  })
  return (
    <Frame title="خوش برگشتی!" sub={<>حساب نداری؟ <Link to="/signup">رایگان بساز</Link></>}>
      <form className="form" onSubmit={submit(go)}>
        {step ? <><DemoCode code={step.demoCode} /><CodeInput value={code} onChange={setCode} /></> : <>
          <Input label="شمارهٔ موبایل" type="tel" autoComplete="username" required value={mobile} onChange={(e) => setMobile(e.target.value)} />
          <Input label="گذرواژه" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></>}
        <Button type="submit" kind="primary" busy={busy}>{step ? 'تأیید کد' : 'ورود'}</Button>
        {!step && <Link to="/reset">گذرواژه‌ام یادم نیست</Link>}
      </form>
      {demo && !step && <div className="note warn"><p>حساب‌های نمونه (گذرواژه: <bdi>Masir-1405</bdi>)</p><div className="actions">{DEMO.map(([m, t]) => <Button key={m} onClick={() => { setMobile(m); setPassword('Masir-1405') }}>{t}</Button>)}</div></div>}
    </Frame>
  )
}

export function Signup() {
  const y = toJ(todayInTehran()).jy
  const [f, setF] = useState({ mobile: '', name: '', password: '', birthYear: y - 17, birthMonth: 1, code: '', acceptTerms: false }), [sent, setSent] = useState<{ demoCode?: string } | null>(null)
  const { act, busy } = useAct(), enter = useEnter()
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  return (
    <Frame title="بیا راه بیفتیم" sub={<>حساب داری؟ <Link to="/login">وارد شو</Link></>}>
      {!sent ? (
        <form className="form" onSubmit={submit(() => act(async () => setSent(await post('/auth/otp', { mobile: f.mobile, purpose: 'signup' }))))}>
          <Input label="شمارهٔ موبایل خودت" type="tel" autoComplete="tel" required placeholder="۰۹۱۲۳۴۵۶۷۸۹" value={f.mobile} onChange={(e) => set({ mobile: e.target.value })} hint="یه کد شش‌رقمی برات پیامک می‌شه." />
          <Button type="submit" kind="primary" busy={busy}>دریافت کد</Button>
        </form>
      ) : (
        <form className="form" onSubmit={submit(() => act(async () => enter(await post<Me>('/auth/signup', f))))}>
          <DemoCode code={sent.demoCode} />
          <CodeInput value={f.code} onChange={(code) => set({ code })} />
          <Input label="چی صدات کنیم؟" autoComplete="name" required maxLength={60} value={f.name} onChange={(e) => set({ name: e.target.value })} />
          <div className="two">
            <Select label="ماه تولد" value={f.birthMonth} onChange={(e) => set({ birthMonth: +e.target.value })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select>
            <Select label="سال تولد" value={f.birthYear} onChange={(e) => set({ birthYear: +e.target.value })}>{Array.from({ length: 60 }, (_, i) => y - 12 - i).map((v) => <option key={v} value={v}>{fa(v)}</option>)}</Select>
          </div>
          <Input label="گذرواژه" type="password" autoComplete="new-password" minLength={8} required value={f.password} onChange={(e) => set({ password: e.target.value })} hint="دست‌کم ۸ نویسه. چند تا کلمهٔ بی‌ربط کنار هم عالیه." />
          <label className="check"><input type="checkbox" checked={f.acceptTerms} onChange={(e) => set({ acceptTerms: e.target.checked })} /><span><Link to="/terms" target={tab()}>شرایط استفاده</Link> و <Link to="/privacy" target={tab()}>حریم خصوصی</Link> رو خوندم و قبول دارم.</span></label>
          <Button type="submit" kind="primary" busy={busy}>ساخت حساب</Button>
          <Button kind="quiet" onClick={() => setSent(null)}>شماره رو عوض می‌کنم</Button>
        </form>
      )}
    </Frame>
  )
}

export function Reset() {
  const [mobile, setMobile] = useState(''), [code, setCode] = useState(''), [password, setPassword] = useState(''), [sent, setSent] = useState<{ demoCode?: string } | null>(null)
  const { act, busy } = useAct(), nav = useNavigate()
  return (
    <Frame title="بازیابی گذرواژه" sub={<Link to="/login">بازگشت به ورود</Link>}>
      {!sent ? (
        <form className="form" onSubmit={submit(() => act(async () => setSent(await post('/auth/otp', { mobile, purpose: 'reset' }))))}>
          <Input label="شمارهٔ موبایل" type="tel" required value={mobile} onChange={(e) => setMobile(e.target.value)} hint="اگه این شماره حساب داشته باشه، کد براش فرستاده می‌شه." />
          <Button type="submit" kind="primary" busy={busy}>دریافت کد</Button></form>
      ) : (
        <form className="form" onSubmit={submit(async () => { if (await act(() => post('/auth/reset', { mobile, code, password }), { ok: 'گذرواژه عوض شد. حالا وارد شو.' })) nav('/login') })}>
          <DemoCode code={sent.demoCode} /><CodeInput value={code} onChange={setCode} />
          <Input label="گذرواژهٔ تازه" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" kind="primary" busy={busy}>ثبت گذرواژه</Button></form>
      )}
    </Frame>
  )
}
