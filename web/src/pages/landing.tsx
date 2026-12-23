import { Check, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { TOPIC_COLORS, TRACKS } from '../../../shared/community.ts'
import { fa, money, todayInTehran, WEEKDAYS, addDays, weekStart } from '../../../shared/dates.ts'
import { PLAN_COPY, type PlanId } from '../../../shared/plans.ts'
import { generatePlan } from '../../../shared/planner.ts'
import { Burst, Peaks, Tizpa, Trail } from '../art.tsx'
import { Brand, useConfig, useMe } from '../ui.tsx'

// ---------- صعود نمایشی بالای صفحه
const DEMO_DAY = [['زیست', 'zomorrod'], ['شیمی', 'firoozeh'], ['فیزیک', 'anar'], ['ریاضی', 'saffron'], ['مرور', 'banafsh']] as const
const CHEERS = ['یکی از ایستگاه‌ها رو بزن!', 'راه افتادیم!', 'داریم گرم می‌شیم…', 'از نصف گذشتیم!', 'یکی دیگه مونده!', 'قلهٔ امروز فتح شد!']

function HeroClimb() {
  const [done, setDone] = useState<number[]>([0]), all = done.length === DEMO_DAY.length
  return (
    <div className="hero-climb">
      <Trail className="wide" stations={DEMO_DAY.map(([name, color], i) => ({ key: i, label: fa(i + 1), name: `ایستگاه ${name}`, color, done: done.includes(i) }))} onPick={(i) => setDone(done.includes(i) ? done.filter((x) => x !== i) : [...done, i])} />
      {all && <Burst big />}
      <p className="say" aria-live="polite">{CHEERS[done.length]}{all && <button onClick={() => setDone([])} aria-label="از اول"><RotateCcw /></button>}</p>
    </div>
  )
}

// ---------- آزمون سرگرمی
const QUIZ = [
  { q: 'دو هفتهٔ دیگه امتحان داری. الان چی‌کار می‌کنی؟', a: ['دو هفته؟ کلی وقته!', 'همین امشب یه برنامهٔ ۱۲ ساعته می‌نویسم', 'کتاب رو باز می‌کنم، بعد یه نگاه کوچیک به گوشی…'] },
  { q: 'برنامهٔ قبلی‌ات چی شد؟', a: ['کدوم برنامه؟', 'سه روز اولش عالی بود', 'دارمش، ولی وسطش حواسم می‌پره'] },
  { q: 'ساعت ده شبه و هنوز دو تا درس مونده.', a: ['شب درازه، تا صبح می‌خونم', 'ولش کن، از شنبه از نو', 'یه ویدیو ببینم، بعد شروع می‌کنم'] },
]
const TYPES = [
  { name: 'دقیقه‌نودی', mood: 'sleep', line: 'زیر فشار خوب کار می‌کنی، ولی هزینه‌اش رو شب امتحان می‌دی.', tip: 'تاریخ امتحان‌هات رو همین امروز ثبت کن. هم‌مسیر هرچی به امتحان نزدیک‌تر بشی سهم اون درس رو بیشتر می‌کنه تا شب آخر فقط مرور بمونه.' },
  { name: 'طوفانی', mood: 'cheer', line: 'شروعت بی‌نظیره. روز چهارم اما خبری ازت نیست.', tip: 'با نصفِ زمانی که فکر می‌کنی می‌تونی شروع کن. هفتهٔ بعد که دیدی شدنیه، نیم ساعت نیم ساعت زیادش کن.' },
  { name: 'حواس‌پرنده', mood: 'think', line: 'نیتت خوبه، فقط گوشی همیشه یه پیشنهاد بهتر داره.', tip: 'تایمر رو بذار روی ۲۵ دقیقه و گوشی رو بفرست یه اتاق دیگه. ۲۵ دقیقهٔ واقعی از دو ساعت نصفه‌نیمه بهتره.' },
] as const

function Quiz({ start }: { start: string }) {
  const [picks, setPicks] = useState<number[]>([]), step = picks.length, end = step === QUIZ.length
  const type = TYPES[[0, 1, 2].reduce((a, b) => (picks.filter((x) => x === b).length > picks.filter((x) => x === a).length ? b : a), picks[2] ?? 0)]!
  return (
    <div className="quiz" aria-live="polite">
      <div className="quiz-art"><Tizpa mood={end ? type.mood : 'think'} size={190} /></div>
      {end ? <div className="quiz-body"><p>تو یه</p><h3 className="verdict">{type.name}</h3><p>هستی! {type.line}</p><p className="tipbox"><b>پیشنهاد تیزپا: </b>{type.tip}</p>
        <div className="actions"><Link className="btn cta" to={start}>برنامه‌ام رو بساز</Link><button className="btn quiet" onClick={() => setPicks([])}><RotateCcw />دوباره</button></div></div>
        : <div className="quiz-body"><small>سؤال {fa(step + 1)} از {fa(QUIZ.length)}</small><h3>{QUIZ[step]!.q}</h3><div className="answers">{QUIZ[step]!.a.map((t, i) => <button key={t} onClick={() => setPicks([...picks, i])}>{t}</button>)}</div></div>}
    </div>
  )
}

// ---------- برنامه‌ریز زنده
const SUBJECTS = [
  { id: 'a', name: 'زیست', color: 'zomorrod', weight: 5 }, { id: 'b', name: 'شیمی', color: 'firoozeh', weight: 5 },
  { id: 'c', name: 'فیزیک', color: 'lajvard', weight: 4 }, { id: 'd', name: 'ریاضی', color: 'saffron', weight: 4 },
]
const WORDS = ['فاجعه', 'لنگ می‌زنم', 'بد نیستم', 'خوبم', 'استادم']

/** همان موتور برنامه‌ریز اصلی، با درس‌های نمونه. */
function TryPlanner() {
  const [mastery, setMastery] = useState([4, 1, 2, 3])
  const from = addDays(weekStart(todayInTehran()), 7)
  const { blocks } = useMemo(() => generatePlan({ subjects: SUBJECTS.map((s, i) => ({ ...s, mastery: mastery[i]! })), exams: [], availability: [200, 200, 150, 200, 150, 200, 100], dayStartMin: 960, from }), [mastery, from])
  return (
    <div className="try" role="group" aria-label="نمونهٔ زندهٔ برنامه‌ریز">
      <div className="knobs">{SUBJECTS.map((s, i) => (
        <label key={s.id} data-c={s.color}><span><i className="dot" /> {s.name}</span><small>{WORDS[mastery[i]! - 1]}</small>
          <input type="range" min={1} max={5} value={mastery[i]} aria-valuetext={WORDS[mastery[i]! - 1]} onChange={(e) => setMastery(mastery.map((m, k) => (k === i ? +e.target.value : m)))} /></label>
      ))}</div>
      <div className="board">{WEEKDAYS.map((d, i) => (
        <div className="day" key={d}><header><b>{d === 'سه‌شنبه' ? 'سه' : d.replace('شنبه', '') || 'شنبه'}</b></header>
          {blocks.filter((b) => b.date === addDays(from, i)).map((b) => { const s = SUBJECTS.find((x) => x.id === b.subjectId)!; return <div key={b.startMin} className="blk" data-c={s.color}><b>{s.name}</b></div> })}
        </div>
      ))}</div>
    </div>
  )
}

export function PlanCards({ prices, action }: { prices?: { plus: number; pro: number }; action: (p: PlanId) => React.ReactNode }) {
  return (
    <div className="plans">{(['free', 'plus', 'pro'] as const).map((id) => (
      <article key={id} className={id === 'plus' ? 'plan pick' : 'plan'}>
        <div><h3>{PLAN_COPY[id].name}</h3><p>{PLAN_COPY[id].line}</p></div>
        <div className="price"><b>{id === 'free' ? 'رایگان' : prices ? money(prices[id]) : '…'}</b><small>{id === 'free' ? 'برای همیشه' : `تومان برای ۳۰ روز${prices ? `، روزی حدود ${money(Math.max(1, Math.round(prices[id] / 30_000)) * 1000)} تومان` : ''}`}</small></div>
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
      <div className="scene hero">
        <nav className="wrap"><Brand /><div className="links"><a className="hide" href="#quiz">چه مدلی درس می‌خونی؟</a><a className="hide" href="#lab">کارگاه کدنویسی</a><a className="hide" href="#plans">پلن‌ها</a><a className="hide" href="#faq">سؤال‌ها</a><Link className="btn" to={me ? '/app' : '/login'}>{me ? 'برنامهٔ من' : 'ورود'}</Link></div></nav>
        <div className="wrap hero-in">
          <div className="hero-text"><h1>اون شنبه‌ای که قرار بود شروع کنی، امروزه</h1>
            <p className="lead">درس‌ها و وقت آزادت رو بگو؛ هم‌مسیر هفته‌ات رو می‌چینه و هر روز ایستگاه به ایستگاه باهات میاد بالا. این هم تیزپاست، همراه مسیرت.</p>
            <div className="actions"><Link className="btn cta" to={start}>شروع رایگان</Link><a className="btn" href="#quiz">اول یه تست کوتاه</a></div></div>
          <HeroClimb />
        </div>
      </div>

      <section className="band" id="quiz"><div className="wrap"><h2>چه مدلی درس می‌خونی؟</h2><p className="sub">سه تا سؤال، بیست ثانیه. تست علمی نیست، ولی احتمالاً خودت رو توش می‌بینی.</p><Quiz start={start} /></div></section>

      <section className="band tinted"><div className="wrap split"><div><h2>بگو کجا لنگ می‌زنی، هفته‌ات خودش چیده می‌شه</h2><p className="sub">نوارها رو جابه‌جا کن و ببین چی می‌شه: درسی که ضعیف‌تری توش، وقت بیشتری می‌گیره. امتحانت که نزدیک بشه، سهمش باز هم بیشتر می‌شه.</p><p className="sub">تو اپ، درس‌ها و ساعت‌های خودت رو می‌ذاری و برنامه همیشه دست خودته؛ هر ایستگاهی رو خواستی جابه‌جا کن.</p><Link className="btn primary" to={start}>با درس‌های خودم امتحان کنم</Link></div><TryPlanner /></div></section>

      <section className="band climb-band"><div className="wrap"><h2>هر دقیقه درس، یک متر صعود</h2><p className="sub">از برج آزادی شروع می‌کنی. ۹۴ ساعت درس که بخونی، رو قلهٔ دماوندی.</p><Peaks /></div></section>

      <section className="band" id="lab"><div className="wrap split lab-band"><div><h2>کد می‌زنی؟ هوش مصنوعی یاد می‌گیری؟ بیا کارگاه</h2><p className="sub">اینجا کنار بقیه یاد می‌گیری: سؤالت رو می‌پرسی، زیر نوشتهٔ بقیه نظر می‌ذاری، جواب هم رو می‌دین و پروژه‌ات رو نشون می‌دی.</p><p className="sub">چهار مسیر قدم‌به‌قدم هم هست، از اولین خط پایتون تا شبکهٔ عصبی. هر قدم با ساختن یه چیز واقعی تموم می‌شه. رایگان برای همه.</p>
        <ul className="lab-tracks">{TRACKS.map((t) => <li key={t.id} data-c={TOPIC_COLORS[t.id]}><b>{t.name}</b><span>{fa(t.steps.length)} قدم</span></li>)}</ul><Link className="btn primary" to={me ? '/lab' : '/signup'}>برم تو کارگاه</Link></div>
        <figure className="sample"><article className="comment"><b>ستارهٔ شمالی</b><p>این چرا هیچ‌وقت تموم نمی‌شه؟ لپ‌تاپم داغ کرد!</p><pre dir="ltr"><code>{'n = 5\nwhile n > 0:\n    print(n)'}</code></pre></article><article className="comment kid"><b>کدباز</b><p>چون <code dir="ltr">n</code> هیچ‌وقت کم نمی‌شه. آخر حلقه یه <code dir="ltr">n -= 1</code> بذار.</p></article><article className="comment kid"><b>ستارهٔ شمالی</b><p>شد! سه ساعت بود داشتم به صفحه نگاه می‌کردم.</p></article><figcaption>نمونهٔ ساختگی از یک گفت‌وگوی کارگاه</figcaption></figure></div></section>

      <section className="band night"><div className="wrap split"><div><h2>یه جاهایی فقط یه آدم به کارت میاد</h2><p className="sub">تو پلن مشاور، یه مشاور ثابت داری که برنامه‌ات رو می‌بینه، جواب پیامت رو می‌ده و ماهی دو بار باهات جلسه می‌ذاره.</p><p className="sub">پیام‌ها رمزشده ذخیره می‌شن و مشاور فقط وقتی پیشرفتت رو می‌بینه که خودت اجازه بدی.</p><Link className="btn cta" to={me ? '/app/counsel' : start}>مشاورم رو پیدا کنم</Link></div>
        <figure className="talk"><ol><li>از صبح نشستم پای شیمی و هیچی جلو نرفته. حالم از استوکیومتری به هم می‌خوره.</li><li className="them">پس امروز شیمی بسه. برو سراغ زیست که روش سواری، شیمی رو می‌ذاریم فردا صبح با ۱۵ تا تست.</li><li>فقط ۱۵ تا؟</li><li className="them">فقط ۱۵ تا. غلط‌هاش رو بیار جلسهٔ پنجشنبه.</li></ol><figcaption>نمونهٔ ساختگی از گفت‌وگو با مشاور</figcaption></figure></div></section>

      <section className="band" id="plans"><div className="wrap"><h2>رایگان راه بیفت. لازم شد، ارتقا بده</h2><p className="sub">هیچ پلنی خودکار تمدید نمی‌شه و با تموم شدنش، برنامه‌ات پاک نمی‌شه.</p>
        <PlanCards prices={cfg?.prices} action={(id) => <Link className={id === 'plus' ? 'btn cta' : 'btn primary'} to={me ? '/app/billing' : '/signup'}>{id === 'free' ? 'رایگان شروع کن' : `شروع با ${PLAN_COPY[id].name}`}</Link>} /></div></section>

      <section className="band tinted"><div className="wrap"><h2>برای خیال راحت پدر و مادرها</h2>
        <ul className="promises">
          <li data-c="firoozeh"><h3>کمترین اطلاعات</h3><p>کد ملی، نام مدرسه و روز دقیق تولد را نمی‌پرسیم. داده‌ای را هم برای تبلیغات به کسی نمی‌دهیم.</p></li>
          <li data-c="lajvard"><h3>اجازه دست خود کاربر</h3><p>مشاور فقط با اجازهٔ دانش‌آموز پیشرفت او را می‌بیند و این اجازه هر لحظه پس‌گرفتنی است.</p></li>
          <li data-c="anar"><h3>رضایت خانواده</h3><p>کاربر زیر {fa(18)} سال برای خرید، گفت‌وگو با مشاور و نوشتن در کارگاه به تأیید پدر، مادر یا سرپرست نیاز دارد. کارگاه پیام خصوصی ندارد و ردوبدل شماره و آیدی در آن بسته است.</p></li>
        </ul></div></section>

      <section className="band" id="faq"><div className="wrap narrow"><h2>سؤال‌هایی که حتماً داری</h2>
        <details><summary>اگه یه روز جا بمونم چی؟</summary><p>هیچی خراب نمی‌شه. برنامه رو دوباره بچین؛ ایستگاه‌های انجام‌شده و اون‌هایی که خودت گذاشتی سر جاشون می‌مونن و بقیه از نو تقسیم می‌شن.</p></details>
        <details><summary>به درد دانشجو هم می‌خوره؟</summary><p>آره. درس‌های ترمت رو وارد می‌کنی، میان‌ترم و پایان‌ترم رو ثبت می‌کنی و معدلت رو هم همون‌جا حساب می‌کنی.</p></details>
        <details><summary>قبولی یا رتبه رو تضمین می‌کنید؟</summary><p>نه، و به کسی که تضمین می‌کنه شک کن. برنامه از روی اهمیت درس، تسلطت، فاصله تا امتحان و وقت آزادت حساب می‌شه؛ بالا رفتنش با خودته.</p></details>
        <details><summary>پولم خودکار کم می‌شه؟</summary><p>نه. هر خرید ۳۰ روزه است و خودکار تمدید نمی‌شه. اگه وسط دوره ارتقا بدی، ارزش روزهای مونده از قیمت پلن جدید کم می‌شه.</p></details>
        <details><summary>می‌تونم حسابم رو کامل پاک کنم؟</summary><p>آره، از بخش حساب. قبلش هم می‌تونی از همهٔ داده‌هات خروجی بگیری.</p></details>
      </div></section>

      <section className="last"><div className="wrap"><Tizpa mood="happy" size={170} /><div><h2>تیزپا بند کوله‌اش رو بسته</h2><p className="sub">دو دقیقه طول می‌کشه تا اولین برنامه‌ات چیده بشه.</p></div><Link className="btn cta" to={start}>بزن بریم</Link></div></section>
      <footer className="wrap footer"><Brand /><div><Link to="/privacy">حریم خصوصی</Link><Link to="/terms">شرایط استفاده</Link></div></footer>
    </>
  )
}

export const Privacy = () => (
  <main className="prose"><Link to="/">بازگشت به صفحهٔ اصلی</Link><h1>حریم خصوصی</h1>
    <h2>چه چیزی نگه می‌داریم</h2><ul><li>نام، شمارهٔ موبایل، سال و ماه تولد، مقطع و رشته</li><li>درس‌ها، برنامه، امتحان‌ها، نمره‌هایی که وارد می‌کنید و زمان تمرکز</li><li>گفت‌وگو با مشاور و موضوع جلسه‌ها که رمزشده ذخیره می‌شوند</li><li>نام مستعار، نوشته‌ها، نظرها، رأی‌ها و گزارش‌های شما در کارگاه</li><li>شمارهٔ والد برای کاربر زیر ۱۸ سال، فقط برای ثبت رضایت</li><li>نوع دستگاه‌های واردشده و سابقهٔ رویدادهای امنیتی، تا یک سال</li></ul>
    <h2>چه کسی می‌بیند</h2><p>مشاور شما نام، مقطع، رشته و پیام‌هایتان را می‌بیند. برنامه و گزارش پیشرفت را فقط با اجازهٔ شما می‌بیند. متن گفت‌وگو با مشاور در پنل مدیر دیده نمی‌شود. نوشته‌های کارگاه عمومی است: همهٔ کاربران واردشده آن‌ها را با نام مستعار شما می‌بینند و مدیر برای رسیدگی به گزارش‌ها می‌تواند نوشته را بردارد یا نوشتن را برای حساب ببندد. برای ارسال کد، شمارهٔ موبایل به سرویس پیامک داده می‌شود؛ درگاه پرداخت هم مبلغ و شرح خرید را می‌گیرد.</p>
    <h2>اختیار شما</h2><p>از بخش حساب می‌توانید داده‌ها را دریافت کنید، اشتراک‌گذاری با مشاور را خاموش کنید، از دستگاه‌های دیگر خارج شوید یا حساب را پاک کنید. پس از حذف، متن نوشته‌های کارگاه هم پاک می‌شود و فقط سابقهٔ مالی بدون نام و شماره باقی می‌ماند.</p></main>
)
export const Terms = () => (
  <main className="prose"><Link to="/">بازگشت به صفحهٔ اصلی</Link><h1>شرایط استفاده</h1>
    <ul><li>ساخت حساب از ۱۳ سالگی ممکن است. زیر ۱۸ سال برای خرید، مشاوره و نوشتن در کارگاه رضایت والد لازم است.</li><li>در کارگاه توهین، تبلیغ، محتوای نامناسب و ردوبدل شماره، آیدی یا نشانی ممنوع است. نوشتهٔ خلاف قانون برداشته می‌شود و ممکن است نوشتن برای آن حساب بسته شود.</li><li>هر اشتراک ۳۰ روزه است و خودکار تمدید نمی‌شود.</li><li>جلسهٔ مشاوره را تا ۲۴ ساعت پیش از شروع می‌توانید لغو کنید.</li><li>برنامه و مشاوره کمک به تصمیم‌گیری است و نتیجهٔ امتحان یا قبولی را تضمین نمی‌کند.</li><li>این سامانه جای خدمات درمانی و اورژانسی نیست. در شرایط بحرانی با ۱۲۳ (اورژانس اجتماعی) یا ۱۱۵ تماس بگیرید.</li></ul></main>
)
