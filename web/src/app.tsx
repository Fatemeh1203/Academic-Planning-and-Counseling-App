import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BookOpen, CalendarDays, ChartColumn, Clock, CodeXml, Flag, CreditCard, GraduationCap, House, LogOut, Menu, MessageCircle, ScrollText, Timer, UserRound, Users, type LucideIcon } from 'lucide-react'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, Link } from 'react-router'
import { fa } from '../../shared/dates.ts'
import { PLAN_COPY } from '../../shared/plans.ts'
import { ApiError, host } from './api.ts'
import { Account, Billing, MockPay, PayCallback, useLogout } from './pages/account.tsx'
import { Login, Reset, Signup } from './pages/auth.tsx'
import { Counsel } from './pages/counsel.tsx'
import { Landing, Privacy, Terms } from './pages/landing.tsx'
import { Subjects, Today, Week } from './pages/plan.tsx'
import { Onboarding } from './pages/setup.tsx'
import { Lab, LabPost, useStanding } from './pages/lab.tsx'
import { AdminAudit, AdminMoney, AdminReports, AdminUsers, Slots, Student, Students } from './pages/staff.tsx'
import { Focus, Gpa, Report } from './pages/tools.tsx'
import type { Me } from './types.ts'
import { Tizpa } from './art.tsx'
import { Brand, Empty, Loading, Modal, NoticeProvider, useConfig, useMe } from './ui.tsx'

type Item = [string, string, LucideIcon]
const NAV: Record<Me['role'], Item[]> = {
  student: [['/app', 'امروز', House], ['/app/plan', 'برنامه', CalendarDays], ['/app/focus', 'تمرکز', Timer], ['/lab', 'کارگاه', CodeXml], ['/app/counsel', 'مشاور', MessageCircle], ['/app/subjects', 'درس و امتحان', BookOpen], ['/app/report', 'گزارش', ChartColumn], ['/app/gpa', 'معدل', GraduationCap], ['/app/billing', 'اشتراک', CreditCard], ['/account', 'حساب', UserRound]],
  counselor: [['/counselor', 'دانش‌آموزان', Users], ['/counselor/slots', 'نوبت‌ها', Clock], ['/lab', 'کارگاه', CodeXml], ['/account', 'حساب', UserRound]],
  admin: [['/admin', 'کاربران', Users], ['/admin/money', 'قیمت و پرداخت', CreditCard], ['/admin/reports', 'گزارش‌ها', Flag], ['/lab', 'کارگاه', CodeXml], ['/admin/audit', 'رویدادها', ScrollText], ['/account', 'حساب', UserRound]],
}
const HOME = { student: '/app', counselor: '/counselor', admin: '/admin' }
const Item = ({ to, label, icon: I, onClick, dot }: { to: string; label: string; icon: LucideIcon; onClick?: () => void; dot?: number }) => <NavLink to={to} onClick={onClick} end={['/app', '/counselor', '/admin'].includes(to)}><I aria-hidden />{label}{!!dot && to === '/lab' && <em aria-label={`${fa(dot)} پاسخ تازه`}>{fa(dot)}</em>}</NavLink>

function Shell({ me }: { me: Me }) {
  const items = NAV[me.role], [more, setMore] = useState(false), logout = useLogout(), short = items.length > 6, dot = useStanding(me.role !== 'student' || me.onboarded)?.fresh
  return (
    <div className="shell"><aside className="side"><Link to={HOME[me.role]} className="brand"><Brand /></Link><nav aria-label="بخش‌ها">{items.map(([to, label, icon]) => <Item key={to} {...{ to, label, icon, dot }} />)}<button onClick={logout}><LogOut aria-hidden />خروج</button></nav>{me.role === 'student' && <div className="foot"><Tizpa size={96} /><p>پلن {PLAN_COPY[me.plan].name}</p></div>}</aside>
      <main className="main"><Outlet /></main>
      <nav className="tabs" aria-label="بخش‌ها">{(short ? items.slice(0, 5) : items).map(([to, label, icon]) => <Item key={to} {...{ to, label, icon, dot }} />)}{short && <button onClick={() => setMore(true)}><Menu aria-hidden />بیشتر</button>}</nav>
      {more && <Modal title="بخش‌های دیگر" onClose={() => setMore(false)}><nav className="more">{items.slice(5).map(([to, label, icon]) => <Item key={to} {...{ to, label, icon }} onClick={() => setMore(false)} />)}<button onClick={logout}><LogOut aria-hidden />خروج</button></nav></Modal>}</div>
  )
}

/** فقط برای مسیریابی است؛ دسترسی واقعی را سرور در هر درخواست بررسی می‌کند. */
function Guard({ role, children, bare }: { role?: Me['role']; children: (me: Me) => ReactNode; bare?: boolean }) {
  const q = useMe()
  if (q.isPending) return <Loading />
  if (q.error) return <Empty title="به سرور وصل نشدیم"><p>{q.error.message}</p><button className="btn" onClick={() => q.refetch()}>دوباره امتحان کن</button></Empty>
  if (!q.data) return <Navigate to="/login" replace />
  if (role && q.data.role !== role) return <Navigate to={HOME[q.data.role]} replace />
  if (q.data.role === 'student' && !q.data.onboarded && !bare) return <Navigate to="/welcome" replace />
  return children(q.data)
}
const S = (P: (p: { me: Me }) => ReactNode) => <Guard role="student">{(me) => <P me={me} />}</Guard>

class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Empty title="این صفحه به مشکل خورد"><p>نگران نباش، هرچی ذخیره کردی سر جاشه.</p><button className="btn" onClick={() => window.location.reload()}>بارگذاری دوباره</button></Empty> : this.props.children }
}

function Top() {
  const { pathname } = useLocation(), demo = useConfig()?.demo
  // بدون آکولاد، مقدار برگشتی scrollTo (در مرورگرهای تازه Promise) تابع پاک‌سازی حساب می‌شود.
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return demo ? <div className="demo-bar">نسخهٔ آزمایشی: داده‌ها نمونه‌اند، پیامک و پرداخت واقعی نیست.{host.note}</div> : null
}

export function App() {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } }))
  return (
    <Crash><QueryClientProvider client={qc}><NoticeProvider><Top />
      <Routes>
        <Route path="/" element={<Landing />} /><Route path="/privacy" element={<Privacy />} /><Route path="/terms" element={<Terms />} />
        <Route path="/login" element={<Login />} /><Route path="/signup" element={<Signup />} /><Route path="/reset" element={<Reset />} />
        <Route path="/welcome" element={<Guard role="student" bare>{(me) => (me.onboarded ? <Navigate to="/app" replace /> : <Onboarding me={me} />)}</Guard>} />
        <Route path="/pay/mock" element={<MockPay />} /><Route path="/pay/callback" element={<Guard role="student" bare>{() => <PayCallback />}</Guard>} />
        <Route element={<Guard>{(me) => <Shell me={me} />}</Guard>}>
          <Route path="/app" element={S(Today)} /><Route path="/app/plan" element={S(Week)} /><Route path="/app/subjects" element={S(Subjects)} /><Route path="/app/focus" element={S(Focus)} />
          <Route path="/app/report" element={S(Report)} /><Route path="/app/gpa" element={S(Gpa)} /><Route path="/app/counsel" element={S(Counsel)} /><Route path="/app/billing" element={S(Billing)} />
          <Route path="/account" element={<Guard>{(me) => <Account me={me} />}</Guard>} />
          <Route path="/lab" element={<Guard>{(me) => <Lab me={me} />}</Guard>} /><Route path="/lab/:id" element={<Guard>{() => <LabPost />}</Guard>} />
          <Route path="/counselor" element={<Guard role="counselor">{() => <Students />}</Guard>} /><Route path="/counselor/slots" element={<Guard role="counselor">{() => <Slots />}</Guard>} /><Route path="/counselor/:id" element={<Guard role="counselor">{() => <Student />}</Guard>} />
          <Route path="/admin" element={<Guard role="admin">{() => <AdminUsers />}</Guard>} /><Route path="/admin/money" element={<Guard role="admin">{() => <AdminMoney />}</Guard>} /><Route path="/admin/reports" element={<Guard role="admin">{() => <AdminReports />}</Guard>} /><Route path="/admin/audit" element={<Guard role="admin">{() => <AdminAudit />}</Guard>} />
        </Route>
        <Route path="*" element={<Empty title="این مسیر به جایی نمی‌رسه"><Link className="btn" to="/">صفحهٔ اصلی</Link></Empty>} />
      </Routes></NoticeProvider></QueryClientProvider></Crash>
  )
}
