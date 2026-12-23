import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { MONTHS, clock, fa, fromJ, jMonthLength, toJ, todayInTehran, WEEKDAYS, jShort, tehranDateOf, tehranMinutesOf, weekdayIndex } from '../../shared/dates.ts'
import { ApiError, get } from './api.ts'
import type { Me, PublicConfig } from './types.ts'

// ---------- داده
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => get<Me>('/me').catch((e) => { if (e instanceof ApiError && e.status === 401) return null; throw e }), staleTime: 30_000 })
export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: () => get<PublicConfig>('/config'), staleTime: 300_000 }).data

// ---------- پیام‌ها و پیشنهاد ارتقا
interface Notice { toast: (text: string, bad?: boolean) => void; upsell: (text: string) => void }
const NoticeCtx = createContext<Notice>({ toast: () => {}, upsell: () => {} })
export const useNotice = () => useContext(NoticeCtx)

export function NoticeProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; text: string; bad: boolean }[]>([])
  const [offer, setOffer] = useState<string | null>(null)
  const toast = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...(bad ? t.slice(-1) : t.filter((x) => !x.bad).slice(-1)), { id, text, bad }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3000)
  }, [])
  return (
    <NoticeCtx value={{ toast, upsell: setOffer }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}</div>
      {offer && (
        <Modal title="این بخش در پلن بالاتر است" onClose={() => setOffer(null)}>
          <p>{offer}</p>
          <div className="actions"><Link className="btn primary" to="/app/billing" onClick={() => setOffer(null)}>دیدن پلن‌ها</Link><Button onClick={() => setOffer(null)}>بعداً</Button></div>
        </Modal>
      )}
    </NoticeCtx>
  )
}

/** اجرای یک عمل: وضعیت انتظار، پیام خطا و تازه‌سازی داده را یک‌جا انجام می‌دهد. */
export function useAct() {
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient(), { toast, upsell } = useNotice()
  const act = useCallback(async <T,>(fn: () => Promise<T>, o: { ok?: string; refresh?: string[] } = {}): Promise<T | undefined> => {
    setBusy(true)
    try {
      const r = await fn()
      if (o.refresh) await Promise.all(o.refresh.map((k) => qc.invalidateQueries({ queryKey: [k] })))
      if (o.ok) toast(o.ok)
      return r
    } catch (e) {
      const x = e as ApiError
      if (x.code === 'needs_plan') upsell(x.message)
      else toast(x instanceof ApiError ? x.message : 'مشکلی پیش آمد. دوباره امتحان کنید.', true)
      if (x.status === 401) qc.invalidateQueries({ queryKey: ['me'] })
    } finally { setBusy(false) }
  }, [qc, toast, upsell])
  return { act, busy }
}

// ---------- کنترل‌ها
export function Button({ kind, busy, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'danger' | 'quiet' | 'icon'; busy?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={`btn ${kind ?? ''} ${className}`}>{children}</button>
}
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>
}
export const Input = ({ label, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) => <Field label={label} hint={hint}>{(id) => <input id={id} {...p} />}</Field>
export const Select = ({ label, hint, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode }) => <Field label={label} hint={hint}>{(id) => <select id={id} {...p}>{children}</select>}</Field>

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
}
export function Rating({ label, value, onChange, low, high }: { label: string; value: number; onChange: (n: number) => void; low: string; high: string }) {
  return (
    <fieldset className="rating"><legend>{label}</legend>
      <div>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={n === value} aria-label={`${label} ${fa(n)} از ۵`} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>{fa(n)}</button>)}</div>
      <small><span>{low}</span><span>{high}</span></small>
    </fieldset>
  )
}
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}><i /></button>
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onMouseDown={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="modal"><header><h2 id={id}>{title}</h2><Button kind="icon" aria-label="بستن" onClick={onClose}><X /></Button></header>{children}</div>
    </dialog>
  )
}
export function JDate({ label, value, onChange, years = 2 }: { label: string; value: string; onChange: (d: string) => void; years?: number }) {
  const j = toJ(value), now = toJ(todayInTehran()).jy, id = useId()
  const set = (y: number, m: number, d: number) => onChange(fromJ(y, m, Math.min(d, jMonthLength(y, m))))
  return (
    <fieldset className="jdate"><legend>{label}</legend>
      <select aria-label="روز" id={id} value={j.jd} onChange={(e) => set(j.jy, j.jm, +e.target.value)}>{Array.from({ length: jMonthLength(j.jy, j.jm) }, (_, i) => <option key={i} value={i + 1}>{fa(i + 1)}</option>)}</select>
      <select aria-label="ماه" value={j.jm} onChange={(e) => set(j.jy, +e.target.value, j.jd)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
      <select aria-label="سال" value={j.jy} onChange={(e) => set(+e.target.value, j.jm, j.jd)}>{Array.from({ length: years }, (_, i) => <option key={i} value={now + i}>{fa(now + i)}</option>)}</select>
      <small>{WEEKDAYS[weekdayIndex(value)]}</small>
    </fieldset>
  )
}
export const TimeSelect = ({ label, value, onChange, from = 300 }: { label: string; value: number; onChange: (m: number) => void; from?: number }) => (
  <Select label={label} value={value} onChange={(e) => onChange(+e.target.value)}>
    {[...new Set([value, ...Array.from({ length: (1440 - from) / 15 }, (_, i) => from + i * 15)])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{clock(m)}</option>)}
  </Select>
)

// ---------- وضعیت‌ها
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h3>{title}</h3>{children}</div>
export const Loading = () => <div className="loading" role="status" aria-label="در حال بارگذاری"><i /><i /><i /></div>
export function Loaded<T>({ q, children }: { q: { data: T | undefined; error: Error | null; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>
  if (q.error) return <Empty title="بارگذاری نشد"><p>{q.error.message}</p><Button onClick={() => q.refetch()}>دوباره امتحان کن</Button></Empty>
  return <Loading />
}
export const Gate = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="gate"><Lock aria-hidden /><h2>{title}</h2><div>{children}</div><Link className="btn primary" to="/app/billing">دیدن پلن‌ها</Link></div>
)
export const PageHead = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => (
  <header className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</header>
)
export const when = (ms: number) => { const d = tehranDateOf(ms); return `${WEEKDAYS[weekdayIndex(d)]} ${jShort(d)}، ${clock(tehranMinutesOf(ms))}` }
export const Brand = () => <span className="brand"><svg viewBox="0 0 40 40" aria-hidden><rect x="24" y="2" width="14" height="16" rx="3.5" className="b1" /><rect x="24" y="22" width="14" height="16" rx="3.5" /><rect x="2" y="2" width="18" height="9" rx="3.5" /><rect x="2" y="15" width="18" height="23" rx="3.5" className="b2" /></svg>هم‌مسیر</span>
