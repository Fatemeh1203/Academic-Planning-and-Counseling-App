import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowRight, BadgeCheck, CalendarPlus, Check, Code, CornerDownLeft, Flag, MessageCircle, PenLine, Search, ThumbsUp, Trash2 } from 'lucide-react'
import { Fragment, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { challengeOf, POST_KINDS, REPORT_REASONS, RULES, TOPIC_COLORS, TOPICS, TRACKS, type PostKind, type ReportReason, type Topic } from '../../../shared/community.ts'
import { fa, jShort, tehranDateOf, todayInTehran, weekStart } from '../../../shared/dates.ts'
import { api, del, get, host, post, put } from '../api.ts'
import { Burst, Tizpa, Trail } from '../art.tsx'
import type { Me } from '../types.ts'
import { Button, Empty, Field, Input, Loaded, Loading, Modal, PageHead, Segmented, Select, useAct } from '../ui.tsx'
import { GuardianNote } from './account.tsx'
import { useSubjects } from './plan.tsx'

interface Who { nick: string; badge: string | null }
interface Summary { id: string; topic: Topic; kind: PostKind; title: string; excerpt: string; author: Who; mine: boolean; createdAt: number; comments: number; votes: number; voted: boolean; solved: boolean; fresh: number }
interface Reply { id: string; parentId: string | null; gone: 'deleted' | 'hidden' | null; body: string; author: Who | null; replyTo: string | null; mine: boolean; createdAt: number; votes: number; voted: boolean }
interface Thread extends Omit<Summary, 'excerpt' | 'comments' | 'solved' | 'fresh'> { body: string; acceptedId: string | null; comments: Reply[] }
export interface Standing { nick: string | null; standing: 'ok' | 'needs_nick' | 'needs_guardian' | 'banned'; fresh: number }
export const useStanding = (on = true) => useQuery({ queryKey: ['lab', 'me'], queryFn: () => get<Standing>('/community/me'), refetchInterval: 60_000, enabled: on }).data

const ago = (ms: number) => { const m = Math.floor((Date.now() - ms) / 60_000); return m < 1 ? 'همین الان' : m < 60 ? `${fa(m)} دقیقه پیش` : m < 1440 ? `${fa(Math.floor(m / 60))} ساعت پیش` : m < 10_080 ? `${fa(Math.floor(m / 1440))} روز پیش` : jShort(tehranDateOf(ms)) }
const HUES = ['lajvard', 'firoozeh', 'anar', 'zomorrod', 'banafsh', 'ajori']

/** متن کاربر همیشه به‌صورت متن خام چاپ می‌شود؛ فقط ``` و ` به قالب کد تبدیل می‌شوند. */
export function Rich({ text }: { text: string }) {
  return <div className="rich">{text.split(/```/).map((part, i) => i % 2
    ? <pre key={i} dir="ltr" tabIndex={0}><code>{part.replace(/^[a-z+#]*\n/i, '').replace(/\s+$/, '')}</code></pre>
    : part.trim() && <p key={i} dir="auto">{part.trim().split(/(`[^`\n]+`)/).map((x, k) => (/^`.+`$/.test(x) ? <code key={k} dir="ltr">{x.slice(1, -1)}</code> : <Fragment key={k}>{x}</Fragment>))}</p>)}</div>
}
const By = ({ who, at, children }: { who: Who; at: number; children?: ReactNode }) => (
  <div className="by"><i data-c={HUES[[...who.nick].reduce((a, c) => a + c.codePointAt(0)!, 0) % HUES.length]} aria-hidden>{[...who.nick][0]}</i><span><b>{who.nick}</b>{who.badge && <span className="tag sun"><BadgeCheck aria-hidden />{who.badge}</span>}{children}<small>{ago(at)}</small></span></div>
)

function Editor({ label, value, onChange, max, placeholder, rows = 5 }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const code = () => {
    const el = ref.current!, a = el.selectionStart, b = el.selectionEnd, head = `${value.slice(0, a)}${a && value[a - 1] !== '\n' ? '\n' : ''}\`\`\`\n`, mid = value.slice(a, b)
    // همگام، تا حرف بعدیِ کاربر داخل کادر بنشیند نه روی دکمه.
    flushSync(() => onChange(`${head}${mid}\n\`\`\`\n${value.slice(b)}`))
    el.focus(); el.setSelectionRange(head.length + mid.length, head.length + mid.length)
  }
  return <Field label={label} hint={<span className="editor-hint"><button type="button" onClick={code}><Code aria-hidden />گذاشتن کد</button><span>{fa(value.length)} از {fa(max)}</span></span>}>{(id) => <textarea ref={ref} id={id} required maxLength={max} rows={rows} dir="auto" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
}

/** تا وقتی کاربر نتواند بنویسد، به جای فرم، قدم لازم را نشان می‌دهد. */
function CanWrite({ children }: { children: ReactNode }) {
  const s = useStanding(), [nick, setNick] = useState(''), [rules, setRules] = useState(false), { act, busy } = useAct()
  if (!s) return <Loading />
  if (s.standing === 'ok') return children
  if (s.standing === 'banned') return <div className="note warn"><p>نوشتن در کارگاه برای این حساب بسته شده. خوندن همچنان بازه.</p></div>
  if (s.standing === 'needs_guardian') return <GuardianNote>برای نوشتن تو کارگاه، یه بار تأیید پدر، مادر یا سرپرستت لازمه. خوندن آزاده.</GuardianNote>
  return (
    <form className="form join" onSubmit={(e) => { e.preventDefault(); act(() => put('/community/nick', { nick, acceptRules: rules }), { ok: 'به کارگاه خوش اومدی!', refresh: ['lab'] }) }}>
      <div className="join-head"><Tizpa head mood="cheer" size={64} /><div><h3>قبل از اولین نوشته، یه نام مستعار بذار</h3><p>بقیه فقط همین رو می‌بینن، نه اسم واقعی و نه شماره‌ات رو.</p></div></div>
      <Input label="نام مستعار" required minLength={3} maxLength={20} placeholder="مثلاً باگ‌شکار" value={nick} onChange={(e) => setNick(e.target.value)} />
      <ul className="rules">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
      <label className="check"><input type="checkbox" required checked={rules} onChange={(e) => setRules(e.target.checked)} /><span>این سه تا قانون رو رعایت می‌کنم.</span></label>
      <Button type="submit" kind="primary" busy={busy}>وارد کارگاه شو</Button>
    </form>
  )
}

interface Draft { topic: Topic; kind: PostKind; title: string; body: string }
const EMPTY: Draft = { topic: 'python', kind: 'question', title: '', body: '' }
/** با بستن ناخواستهٔ پنجره، نوشتهٔ نیمه‌کاره از دست نمی‌رود. */
let kept: Draft | null = null

function Composer({ start, onClose }: { start: Partial<Draft>; onClose: () => void }) {
  const [f, setF] = useState<Draft>(() => (start.title || !kept ? { ...EMPTY, ...start } : kept)), { act, busy } = useAct(), nav = useNavigate()
  const set = (p: Partial<Draft>) => { const n = { ...f, ...p }; kept = n; setF(n) }
  return (
    <Modal title="چی تو سرته؟" onClose={onClose}><CanWrite>
      <form className="form" onSubmit={async (e) => { e.preventDefault(); const r = await act(() => post<{ id: string }>('/community/posts', f), { ok: 'رفت روی دیوار کارگاه!', refresh: ['lab'] }); if (r) { kept = null; nav(`/lab/${r.id}`, { replace: true }) } }}>
        <Segmented label="نوع نوشته" value={f.kind} options={Object.entries(POST_KINDS) as [PostKind, string][]} onChange={(kind) => set({ kind })} />
        <Select label="موضوع" value={f.topic} onChange={(e) => set({ topic: e.target.value as Topic })}>{Object.entries(TOPICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input label="عنوان" required maxLength={100} placeholder={f.kind === 'question' ? 'سؤالت تو یه خط' : f.kind === 'project' ? 'چی ساختی؟' : 'دربارهٔ چی حرف بزنیم؟'} value={f.title} onChange={(e) => set({ title: e.target.value })} />
        <Editor label="توضیح" max={5000} rows={7} value={f.body} onChange={(body) => set({ body })} placeholder={f.kind === 'question' ? 'چی می‌خواستی بشه، چی شد، و تا حالا چی رو امتحان کردی؟' : 'با جزئیات بگو تا بقیه راحت‌تر جواب بدن.'} />
        <Button type="submit" kind="primary" busy={busy}>بفرست</Button>
      </form></CanWrite></Modal>
  )
}

function Vote({ id, votes, voted, mine }: { id: string; votes: number; voted: boolean; mine: boolean }) {
  const { act, busy } = useAct()
  return <button className="mini-btn" aria-pressed={voted} disabled={mine || busy} aria-label={`به دردم خورد، ${fa(votes)} رأی`} title={mine ? 'رأی بقیه به نوشتهٔ تو' : 'به دردم خورد'} onClick={() => act(() => post('/community/vote', { id, on: !voted }), { refresh: ['lab'] })}><ThumbsUp aria-hidden />{fa(votes)}</button>
}
function ReportIt({ id }: { id: string }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState<ReportReason>('rude'), { act, busy } = useAct()
  return <><button className="mini-btn" onClick={() => setOpen(true)}><Flag aria-hidden />گزارش</button>{open && <Modal title="گزارش به مدیر" onClose={() => setOpen(false)}><form className="form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post('/community/report', { id, reason }), { ok: 'گزارشت رسید. ممنون که حواست هست.' })) setOpen(false) }}>
    <p>نویسنده نمی‌فهمه چه کسی گزارش داده.</p><Select label="مشکلش چیه؟" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>{Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
    <p><small>اگه کسی اذیتت کرده یا حس خطر می‌کنی، به یه بزرگ‌تر قابل اعتماد هم بگو یا با ۱۲۳ (اورژانس اجتماعی) تماس بگیر.</small></p><Button type="submit" kind="primary" busy={busy}>گزارش می‌دم</Button></form></Modal>}</>
}
function Remove({ path, onDone }: { path: string; onDone?: () => void }) {
  const [sure, setSure] = useState(false), { act, busy } = useAct()
  return <button className="mini-btn bad" disabled={busy} onBlur={() => setSure(false)} onClick={async () => { if (!sure) return setSure(true); if (await act(() => del(path), { ok: 'حذف شد', refresh: onDone ? [] : ['lab'] })) onDone?.() }}><Trash2 aria-hidden />{sure ? 'مطمئنم، پاکش کن' : 'حذف'}</button>
}

// ---------- گفت‌وگوها
function Feed({ topic, setTopic, onNew }: { topic: Topic | ''; setTopic: (t: Topic | '') => void; onNew: (d: Partial<Draft>) => void }) {
  const [text, setText] = useState(''), [find, setFind] = useState(''), [mine, setMine] = useState(false), standing = useStanding(), dare = challengeOf(weekStart(todayInTehran()))
  const q = useInfiniteQuery({
    queryKey: ['lab', 'posts', topic, find, mine], initialPageParam: 0, refetchInterval: 30_000,
    queryFn: ({ pageParam }) => get<{ posts: Summary[]; next: number | null }>(`/community/posts?topic=${topic}&q=${encodeURIComponent(find)}&mine=${mine ? 1 : 0}${pageParam ? `&before=${pageParam}` : ''}`),
    getNextPageParam: (l) => l.next,
  })
  return (
    <div className="lab-cols">
      <section className="stack-y">
        <div className="topics" role="group" aria-label="موضوع"><button aria-pressed={!topic && !mine} onClick={() => { setTopic(''); setMine(false) }}>همه</button><button aria-pressed={mine} onClick={() => { setMine(!mine); setTopic('') }}>گفت‌وگوهای من{!!standing?.fresh && <em>{fa(standing.fresh)}</em>}</button>{(Object.entries(TOPICS) as [Topic, string][]).map(([k, v]) => <button key={k} data-c={TOPIC_COLORS[k]} aria-pressed={topic === k} onClick={() => { setTopic(topic === k ? '' : k); setMine(false) }}><i className="dot" />{v}</button>)}</div>
        <form className="find" role="search" onSubmit={(e) => { e.preventDefault(); setFind(text) }}><Search aria-hidden /><input aria-label="جست‌وجو در کارگاه" placeholder="شاید قبلاً یکی پرسیده…" value={text} maxLength={60} onChange={(e) => { setText(e.target.value); if (!e.target.value) setFind('') }} /><Button type="submit">بگرد</Button></form>
        <Loaded q={{ data: q.data, error: q.error, refetch: q.refetch }}>{(d) => { const list = d.pages.flatMap((p) => p.posts); return list.length ? <ul className="posts">{list.map((p) => (
          <li key={p.id} data-c={TOPIC_COLORS[p.topic]} className="post-card"><div className="post-tags"><span className="topic">{TOPICS[p.topic]}</span><span>{POST_KINDS[p.kind]}</span>{p.solved && <span className="solved"><Check aria-hidden />حل شد</span>}{p.fresh > 0 && <span className="tag sun">{fa(p.fresh)} پاسخ تازه</span>}</div>
            <h3><Link to={`/lab/${p.id}`}>{p.title}</Link></h3>{p.excerpt && <p dir="auto">{p.excerpt}{p.excerpt.length >= 160 && '…'}</p>}
            <footer><By who={p.author} at={p.createdAt} /><span className="counts"><span title="نظر"><MessageCircle aria-hidden />{fa(p.comments)}</span><span title="به درد خورده"><ThumbsUp aria-hidden />{fa(p.votes)}</span></span></footer></li>))}</ul>
          : <Empty title={find ? 'چیزی پیدا نشد' : mine ? 'هنوز تو گفت‌وگویی نبودی' : 'اینجا هنوز ساکته'} mood="think"><p>{find ? 'پس احتمالاً سؤالت تازه است. بپرسش!' : 'اولین نفری باش که یه چیزی می‌نویسه.'}</p><Button kind="primary" onClick={() => onNew({ topic: topic || 'python', title: find })}><PenLine />بنویس</Button></Empty> }}</Loaded>
        {q.hasNextPage && <Button busy={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>قدیمی‌ترها</Button>}
      </section>
      <aside className="stack-y"><section className="dare"><div><small>چالش این هفته</small><h2>{dare.title}</h2><p>{dare.text}</p><Button onClick={() => onNew({ topic: dare.topic, kind: 'project', title: `چالش هفته: ${dare.title}` })}>راه‌حلم رو می‌ذارم</Button></div><Tizpa mood="think" size={104} /></section>
        <section className="panel"><h2>سه قانون کارگاه</h2><ul className="rules">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>{standing?.nick && <small>اینجا تو رو به اسم «{standing.nick}» می‌شناسن.</small>}</section></aside>
    </div>
  )
}

// ---------- مسیرهای یادگیری
function Tracks({ me, onNew }: { me: Me; onNew: (d: Partial<Draft>) => void }) {
  const q = useQuery({ queryKey: ['steps'], queryFn: () => get<string[]>('/community/steps') }), [at, setAt] = useState(0), { act } = useAct(), student = me.role === 'student', [party, setParty] = useState<{ n: number; big: boolean } | null>(null)
  const done = q.data ?? [], t = TRACKS[at]!, count = (x: typeof t) => x.steps.filter((s) => done.includes(s.id)).length
  const toggle = async (id: string) => {
    const on = !done.includes(id), last = on && count(t) === t.steps.length - 1
    if (await act(() => put(`/community/steps/${id}`, { done: on }), { refresh: ['steps'], ok: on ? (last ? `${t.name} رو تا قله رفتی!` : 'یه قدم بالاتر!') : undefined })) setParty(on ? { n: Date.now(), big: last } : null)
  }
  return (
    <><div className="track-pick" role="group" aria-label="مسیر">{TRACKS.map((x, i) => <button key={x.id} data-c={TOPIC_COLORS[x.id]} aria-pressed={i === at} onClick={() => { setAt(i); setParty(null) }}><b>{x.name}</b><span>{fa(count(x))} از {fa(x.steps.length)} قدم</span><span className="bar" aria-hidden><i style={{ width: `${(count(x) / x.steps.length) * 100}%` }} /></span></button>)}</div>
      <div className="track"><section className="scene track-scene"><div className="track-text"><h2>{t.name}</h2><p>{t.line}</p></div><div className="track-art"><Trail stations={t.steps.map((s, i) => ({ key: s.id, label: fa(i + 1), name: s.title, color: TOPIC_COLORS[t.id], done: done.includes(s.id) }))} onPick={(i) => toggle(t.steps[i]!.id)} />{party && <Burst key={party.n} big={party.big} />}</div></section>
        <section className="stack-y"><ol className="lab-steps" data-c={TOPIC_COLORS[t.id]}>{t.steps.map((s, i) => { const on = done.includes(s.id); return (
          <li key={s.id} className={on ? 'done' : ''}><button className="step-no" aria-pressed={on} aria-label={`${s.title} انجام شد`} onClick={() => toggle(s.id)}>{on ? <Check /> : fa(i + 1)}</button>
            <div><h3>{s.title}</h3><p>{s.learn}</p><p className="build"><b>بساز:</b> {s.build}</p><div className="step-links"><button onClick={() => onNew({ topic: t.id, kind: 'question', title: `${s.title}: ` })}>گیر کردم</button><button onClick={() => onNew({ topic: t.id, kind: 'project', title: `پروژهٔ «${s.title}»` })}>ساختمش، ببینین!</button></div></div></li>) })}</ol>
          {student && <AddToPlan name={t.name} color={TOPIC_COLORS[t.id]} />}</section></div>
      <p className="sub">همهٔ قدم‌ها روی کامپیوتر خودت انجام می‌شن و حساب هیچ سرویس خارجی‌ای لازم ندارن. پایتون و کتابخونه‌هاش رایگانن.</p></>
  )
}
function AddToPlan({ name, color }: { name: string; color: string }) {
  const list = useSubjects().data, { act, busy } = useAct()
  if (!list) return null
  return <div className="note">{list.some((s) => s.name === name) ? <><p>«{name}» بین درس‌هاته. هفته رو که بچینی، وقتش رو می‌گیره.</p><Link className="btn" to="/app/plan">رفتن به برنامه</Link></>
    : <><p>می‌خوای هر هفته براش وقت کنار بذارم؟ مثل بقیهٔ درس‌ها میاد تو برنامه‌ات.</p><Button busy={busy} onClick={() => act(() => post('/study/subjects', { name, color, weight: 3, mastery: 1 }), { ok: 'اضافه شد. حالا هفته رو دوباره بچین', refresh: ['subjects'] })}><CalendarPlus />بذارش تو برنامه‌ام</Button></>}</div>
}

export function Lab({ me }: { me: Me }) {
  const [p, setP] = useSearchParams(), tab = p.get('tab') === 'paths' ? 'paths' : 'talk', raw = p.get('topic') ?? '', topic = raw in TOPICS ? (raw as Topic) : '', [draft, setDraft] = useState<Partial<Draft> | null>(null)
  return (
    <><PageHead title="کارگاه کد و هوش مصنوعی" sub="گیر کردی؟ بپرس. بلدی؟ جواب بده. چیزی ساختی؟ نشونش بده."><Button kind="primary" onClick={() => setDraft(topic ? { topic } : {})}><PenLine />یه چیزی بنویس</Button></PageHead>
      {host.embedded && <div className="note warn"><p>این نسخه نمایشیه و به سرور وصل نیست: گفت‌وگوها ساختگی‌ان و نوشته‌ات رو فقط خودت می‌بینی.</p></div>}
      <div><Segmented label="بخش" value={tab} options={[['talk', 'گفت‌وگوها'], ['paths', 'مسیرهای یادگیری']]} onChange={(t) => setP(t === 'paths' ? { tab: t } : {})} /></div>
      {tab === 'paths' ? <Tracks me={me} onNew={setDraft} /> : <Feed topic={topic} setTopic={(t) => setP(t ? { topic: t } : {})} onNew={setDraft} />}
      {draft && <Composer start={draft} onClose={() => setDraft(null)} />}</>
  )
}

// ---------- یک گفت‌وگو
function CommentForm({ postId, replyTo, label, onDone }: { postId: string; replyTo?: string; label: string; onDone?: () => void }) {
  const [body, setBody] = useState(''), { act, busy } = useAct()
  return <form className="form comment-form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => post(`/community/posts/${postId}/comments`, { body, replyTo: replyTo ?? null }), { ok: 'فرستاده شد', refresh: ['lab'] })) { setBody(''); onDone?.() } }}>
    <Editor label={label} rows={3} max={3000} value={body} onChange={setBody} /><div className="actions"><Button type="submit" kind="primary" busy={busy}>بفرست</Button>{onDone && <Button kind="quiet" onClick={onDone}>بی‌خیال</Button>}</div></form>
}
export function LabPost() {
  const { id } = useParams(), nav = useNavigate(), q = useQuery({ queryKey: ['lab', 'post', id], queryFn: () => get<Thread>(`/community/posts/${id}`), refetchInterval: 15_000, retry: false }), { act } = useAct(), [to, setTo] = useState<string | null>(null)
  const back = <Link className="back" to="/lab"><ArrowRight aria-hidden />همهٔ گفت‌وگوها</Link>
  if (q.error) return <>{back}<Empty title="این نوشته دیگه اینجا نیست" mood="think"><p>یا نویسنده پاکش کرده، یا داره بررسی می‌شه.</p></Empty></>
  return <Loaded q={q}>{(d) => {
    const tops = d.comments.filter((c) => !c.parentId).sort((a, b) => Number(b.id === d.acceptedId) - Number(a.id === d.acceptedId) || a.createdAt - b.createdAt), live = d.comments.filter((c) => !c.gone).length
    const accept = (commentId: string | null) => act(() => api('POST', `/community/posts/${d.id}/accept`, { commentId }), { ok: commentId ? 'به‌عنوان جواب انتخاب شد' : undefined, refresh: ['lab'] })
    const item = (c: Reply) => (
      <article className={c.id === d.acceptedId ? 'comment best' : 'comment'}>
        {c.gone ? <p className="gone">{c.gone === 'deleted' ? 'این نظر حذف شده.' : 'این نظر در حال بررسیه.'}</p> : <>
          <By who={c.author!} at={c.createdAt}>{c.id === d.acceptedId && <span className="solved"><Check aria-hidden />جواب منتخب</span>}</By>{c.replyTo && <small className="reply-to">در جواب {c.replyTo}</small>}<Rich text={c.body} />
          <div className="mini"><Vote id={c.id} votes={c.votes} voted={c.voted} mine={c.mine} /><button className="mini-btn" aria-expanded={to === c.id} onClick={() => setTo(to === c.id ? null : c.id)}><CornerDownLeft aria-hidden />پاسخ</button>
            {d.mine && d.kind === 'question' && !c.mine && <button className="mini-btn" aria-pressed={c.id === d.acceptedId} onClick={() => accept(c.id === d.acceptedId ? null : c.id)}><Check aria-hidden />{c.id === d.acceptedId ? 'برداشتن انتخاب' : 'مشکلم حل شد'}</button>}
            {c.mine ? <Remove path={`/community/comments/${c.id}`} /> : <ReportIt id={c.id} />}</div>
          {to === c.id && <CanWrite><CommentForm postId={d.id} replyTo={c.id} label={`پاسخ به ${c.author!.nick}`} onDone={() => setTo(null)} /></CanWrite>}</>}
      </article>)
    return (
      <div className="thread">{back}
        <article className="panel post-full" data-c={TOPIC_COLORS[d.topic]}><div className="post-tags"><span className="topic">{TOPICS[d.topic]}</span><span>{POST_KINDS[d.kind]}</span>{d.acceptedId && <span className="solved"><Check aria-hidden />حل شد</span>}</div><h1>{d.title}</h1><By who={d.author} at={d.createdAt} /><Rich text={d.body} />
          <div className="mini"><Vote id={d.id} votes={d.votes} voted={d.voted} mine={d.mine} />{d.mine ? <Remove path={`/community/posts/${d.id}`} onDone={() => nav('/lab', { replace: true })} /> : <ReportIt id={d.id} />}</div></article>
        <h2>{live ? `${fa(live)} نظر` : 'هنوز کسی چیزی نگفته'}</h2>
        {tops.length > 0 && <ol className="comments">{tops.map((c) => { const kids = d.comments.filter((x) => x.parentId === c.id); return <li key={c.id}>{item(c)}{kids.length > 0 && <ol>{kids.map((k) => <li key={k.id}>{item(k)}</li>)}</ol>}</li> })}</ol>}
        <section className="panel"><CanWrite><CommentForm postId={d.id} label={d.kind === 'question' ? 'جواب یا راهنمایی تو' : 'نظر تو'} /></CanWrite></section></div>)
  }}</Loaded>
}
