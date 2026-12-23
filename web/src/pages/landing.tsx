import { Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { fa, money, todayInTehran, WEEKDAYS, addDays, weekStart } from '../../../shared/dates.ts'
import { PLAN_COPY, type PlanId } from '../../../shared/plans.ts'
import { generatePlan } from '../../../shared/planner.ts'
import { Brand, useConfig, useMe } from '../ui.tsx'

const SUBJECTS = [
  { id: 'a', name: 'زیست', color: 'zomorrod', weight: 5 }, { id: 'b', name: 'شیمی', color: 'firoozeh', weight: 5 },
  { id: 'c', name: 'فیزیک', color: 'lajvard', weight: 4 }, { id: 'd', name: 'ریاضی', color: 'saffron', weight: 4 },
]
const WORDS = ['خیلی کم', 'کم', 'متوسط', 'خوب', 'عالی']

/** همان موتور برنامه‌ریز اصلی، با درس‌های نمونه. */
function TryPlanner() {
  const [mastery, setMastery] = useState([4, 1, 2, 3])
  const from = addDays(weekStart(todayInTehran()), 7)
  const { blocks } = useMemo(() => generatePlan({ subjects: SUBJECTS.map((s, i) => ({ ...s, mastery: mastery[i]! })), exams: [], availability: [200, 200, 150, 200, 150, 200, 100], dayStartMin: 960, from }), [mastery, from])
  return (
    <div className="try" aria-label="نمونهٔ زندهٔ برنامه‌ریز">
      <div className="knobs">{SUBJECTS.map((s, i) => (
        <label key={s.id} data-c={s.color}><span><i className="dot" /> تسلط بر {s.name}</span><small>{WORDS[mastery[i]! - 1]}</small>
          <input type="range" min={1} max={5} value={mastery[i]} aria-valuetext={WORDS[mastery[i]! - 1]} onChange={(e) => setMastery(mastery.map((m, k) => (k === i ? +e.target.value : m)))} /></label>
      ))}</div>
      <div className="board">{WEEKDAYS.map((d, i) => (
        <div className="day" key={d}><header><b>{d === 'سه‌شنبه' ? 'سه' : d.replace('شنبه', '') || 'شنبه'}</b></header>
          {blocks.filter((b) => b.date === addDays(from, i)).map((b) => { const s = SUBJECTS.find((x) => x.id === b.subjectId)!; return <div key={b.startMin} className="blk" data-c={s.color}><b>{s.name}</b></div> })}
        </div>
      ))}</div>
      <small>نمونه با درس‌های فرضی. تسلط را تغییر دهید تا هفته دوباره چیده شود.</small>
    </div>
  )
}

export function PlanCards({ prices, action }: { prices?: { plus: number; pro: number }; action: (p: PlanId) => React.ReactNode }) {
  return (
    <div className="plans">{(['free', 'plus', 'pro'] as const).map((id) => (
      <article key={id} className={id === 'plus' ? 'plan pick' : 'plan'}>
        <div><h3>{PLAN_COPY[id].name}</h3><p>{PLAN_COPY[id].line}</p></div>
        <div className="price"><b>{id === 'free' ? 'رایگان' : prices ? money(prices[id]) : '…'}</b><small>{id === 'free' ? 'بدون محدودیت زمانی' : 'تومان برای ۳۰ روز'}</small></div>
        <ul>{PLAN_COPY[id].features.map((f) => <li key={f}><Check aria-hidden />{f}</li>)}</ul>
        {action(id)}
      </article>
    ))}</div>
  )
}

export function Landing() {
  const cfg = useConfig(), me = useMe().data
  const start = me ? '/app' : '/signup'
  return (
    <>
      <div className="top"><div className="wrap">
        <nav><Brand /><div className="links"><a className="hide" href="#plans">پلن‌ها</a><a className="hide" href="#faq">پرسش‌ها</a><Link className="btn" to={me ? '/app' : '/login'}>{me ? 'رفتن به برنامه' : 'ورود'}</Link></div></nav>
        <div className="hero">
          <div><h1>هفته‌ات را از روی نقطه‌ضعف‌هایت بچین</h1>
            <p className="lead">درس‌ها، وقت آزاد و تاریخ امتحان‌ها را بگویید تا برنامه‌ای شدنی بگیرید. اگر همراه انسانی خواستید، مشاور هم کنار شماست.</p>
            <div className="actions"><Link className="btn cta" to={start}>شروع رایگان</Link><a className="btn ghost" href="#plans">دیدن پلن‌ها</a></div></div>
          <TryPlanner />
        </div>
      </div></div>
      <section className="band"><div className="wrap"><h2>از فهرست درس تا هفتهٔ مرتب</h2>
        <ol className="steps">
          <li data-c="anar"><h3>درس‌ها را وزن بدهید</h3><p>برای هر درس، اهمیت و میزان تسلط را از ۱ تا ۵ مشخص کنید. دانشجو هم درس‌های ترمش را وارد می‌کند.</p></li>
          <li data-c="saffron"><h3>برنامه چیده می‌شود</h3><p>درس ضعیف‌تر و امتحان نزدیک‌تر سهم بیشتری می‌گیرند. دلیل سهم هر درس را هم می‌بینید.</p></li>
          <li data-c="lajvard"><h3>اجرا و اصلاح</h3><p>بلوک‌ها را تیک بزنید، با تایمر تمرکز کنید و هر هفته از روی گزارش، برنامه را سبک یا سنگین کنید.</p></li>
        </ol></div></section>
      <section className="band tinted" id="plans"><div className="wrap"><h2>با رایگان شروع کنید، هر وقت لازم شد ارتقا دهید</h2>
        <PlanCards prices={cfg?.prices} action={(id) => <Link className={id === 'free' ? 'btn primary' : 'btn'} to={me ? '/app/billing' : '/signup'}>{id === 'free' ? 'ساخت حساب' : `شروع با ${PLAN_COPY[id].name}`}</Link>} /></div></section>
      <section className="band safe"><div className="wrap"><h2>اطلاعات تحصیلی، خصوصی می‌ماند</h2>
        <ul className="steps">
          <li><h3>کمترین اطلاعات</h3><p>کد ملی، نام مدرسه و روز دقیق تولد را نمی‌پرسیم. برای تبلیغات هم داده‌ای به کسی نمی‌دهیم.</p></li>
          <li><h3>اجازه دست شماست</h3><p>مشاور فقط وقتی پیشرفت را می‌بیند که خودتان روشنش کنید. هر لحظه می‌توانید خاموشش کنید.</p></li>
          <li><h3>رضایت خانواده</h3><p>کاربر زیر {fa(18)} سال برای خرید و گفت‌وگو با مشاور به تأیید پدر، مادر یا سرپرست نیاز دارد.</p></li>
        </ul></div></section>
      <section className="band" id="faq"><div className="wrap"><h2>پرسش‌های رایج</h2>
        <details><summary>پرداخت خودکار تمدید می‌شود؟</summary><p>نه. هر خرید ۳۰ روز اعتبار دارد و بعد از آن حساب به پلن رایگان برمی‌گردد. درس‌ها و برنامه‌تان پاک نمی‌شود.</p></details>
        <details><summary>اگر وسط دوره پلن را ارتقا بدهم چه می‌شود؟</summary><p>ارزش روزهای باقی‌ماندهٔ پلن قبلی از مبلغ پلن جدید کم می‌شود.</p></details>
        <details><summary>برنامهٔ خودکار چطور کار می‌کند؟</summary><p>یک محاسبهٔ روشن بر پایهٔ اهمیت درس، میزان تسلط، فاصله تا امتحان و وقت آزاد شماست. قبولی یا رتبه‌ای را پیش‌بینی یا تضمین نمی‌کند.</p></details>
        <details><summary>می‌توانم حسابم را کامل پاک کنم؟</summary><p>بله، از بخش حساب. پیش از آن هم می‌توانید از همهٔ داده‌هایتان خروجی بگیرید.</p></details>
      </div></section>
      <footer className="wrap footer"><Brand /><div><Link to="/privacy">حریم خصوصی</Link><Link to="/terms">شرایط استفاده</Link></div></footer>
    </>
  )
}

export const Privacy = () => (
  <main className="prose"><Link to="/">بازگشت به صفحهٔ اصلی</Link><h1>حریم خصوصی</h1>
    <h2>چه چیزی نگه می‌داریم</h2><ul><li>نام، شمارهٔ موبایل، سال و ماه تولد، مقطع و رشته</li><li>درس‌ها، برنامه، امتحان‌ها، نمره‌هایی که وارد می‌کنید و زمان تمرکز</li><li>گفت‌وگو با مشاور و موضوع جلسه‌ها که رمزشده ذخیره می‌شوند</li><li>شمارهٔ والد برای کاربر زیر ۱۸ سال، فقط برای ثبت رضایت</li><li>نوع دستگاه‌های واردشده و سابقهٔ رویدادهای امنیتی، تا یک سال</li></ul>
    <h2>چه کسی می‌بیند</h2><p>مشاور شما نام، مقطع، رشته و پیام‌هایتان را می‌بیند. برنامه و گزارش پیشرفت را فقط با اجازهٔ شما می‌بیند. متن گفت‌وگوها در پنل مدیر دیده نمی‌شود. برای ارسال کد، شمارهٔ موبایل به سرویس پیامک داده می‌شود؛ درگاه پرداخت هم مبلغ و شرح خرید را می‌گیرد.</p>
    <h2>اختیار شما</h2><p>از بخش حساب می‌توانید داده‌ها را دریافت کنید، اشتراک‌گذاری با مشاور را خاموش کنید، از دستگاه‌های دیگر خارج شوید یا حساب را پاک کنید. پس از حذف، فقط سابقهٔ مالی بدون نام و شماره باقی می‌ماند.</p></main>
)
export const Terms = () => (
  <main className="prose"><Link to="/">بازگشت به صفحهٔ اصلی</Link><h1>شرایط استفاده</h1>
    <ul><li>ساخت حساب از ۱۳ سالگی ممکن است. زیر ۱۸ سال برای خرید و مشاوره رضایت والد لازم است.</li><li>هر اشتراک ۳۰ روزه است و خودکار تمدید نمی‌شود.</li><li>جلسهٔ مشاوره را تا ۲۴ ساعت پیش از شروع می‌توانید لغو کنید.</li><li>برنامه و مشاوره کمک به تصمیم‌گیری است و نتیجهٔ امتحان یا قبولی را تضمین نمی‌کند.</li><li>این سامانه جای خدمات درمانی و اورژانسی نیست. در شرایط بحرانی با ۱۲۳ (اورژانس اجتماعی) یا ۱۱۵ تماس بگیرید.</li></ul></main>
)
