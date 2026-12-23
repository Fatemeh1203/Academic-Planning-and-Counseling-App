import { useId, useMemo } from 'react'
import { fa, money } from '../../shared/dates.ts'
import { MILESTONES, nextMilestone } from '../../shared/climb.ts'

/** تیزپا، یوز همراه کاربر. حالت چهره با وضعیت کاربر عوض می‌شود. */
export type Mood = 'happy' | 'cheer' | 'sleep' | 'think'
function Face({ mood }: { mood: Mood }) {
  const dark = '#2b1708'
  return (
    <g>
      {[22, 78].map((x) => <g key={x}><circle cx={x} cy="24" r="13" fill="#e79a2f" /><circle cx={x} cy="25" r="7" fill="#5a3517" /></g>)}
      <ellipse cx="50" cy="53" rx="39" ry="36" fill="#f7b548" />
      <ellipse cx="50" cy="71" rx="21" ry="15" fill="#fff4df" />
      {[[41, 25], [50, 21], [59, 25], [35, 33], [65, 33], [50, 31], [16, 55], [19, 65], [84, 55], [81, 65]].map(([x, y]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.7" ry="3.3" fill="#7a4519" />)}
      {mood === 'sleep' || mood === 'cheer'
        ? <g fill="none" stroke={dark} strokeWidth="4" strokeLinecap="round">{[33, 67].map((x) => <path key={x} d={mood === 'cheer' ? `M${x - 7} 53q7 -9 14 0` : `M${x - 7} 50q7 7 14 0`} />)}</g>
        : [33, 67].map((x) => <g key={x}><ellipse cx={x} cy="50" rx="7" ry="8.5" fill={dark} /><circle cx={mood === 'think' ? x + 2.5 : x + 2} cy={mood === 'think' ? 45 : 47} r="2.8" fill="#fff" /></g>)}
      <g fill="none" stroke={dark} strokeWidth="3.4" strokeLinecap="round"><path d="M29 60q0 9 6 14" /><path d="M71 60q0 9 -6 14" /></g>
      <path d="M44 62h12q1 0 .4 1l-5 6q-1.4 1.4 -2.8 0l-5 -6q-.6 -1 .4 -1z" fill={dark} />
      {mood === 'cheer' ? <path d="M40 73q10 4 20 0q-2 11 -10 11t-10 -11z" fill="#c9322c" /> : <path d="M50 69v4M50 73q-5 5 -10 1M50 73q5 5 10 1" fill="none" stroke={dark} strokeWidth="2.8" strokeLinecap="round" />}
    </g>
  )
}
const Body = ({ mood }: { mood: Mood }) => (
  <g>
    <path d="M72 138q30 6 28 -22" fill="none" stroke="#f0a63a" strokeWidth="10" strokeLinecap="round" /><path d="M100 122v-6" stroke="#5a3517" strokeWidth="10" strokeLinecap="round" />
    <rect x="14" y="86" width="26" height="50" rx="12" fill="#e4402f" />
    <rect x="29" y="82" width="46" height="62" rx="21" fill="#f7b548" /><rect x="40" y="96" width="26" height="42" rx="13" fill="#fff4df" />
    <path d="M36 88v34" stroke="#b92c1f" strokeWidth="7" strokeLinecap="round" />
    <rect x="31" y="132" width="17" height="20" rx="8" fill="#e79a2f" /><rect x="56" y="132" width="17" height="20" rx="8" fill="#e79a2f" />
    {mood === 'cheer' ? <path d="M33 98L14 72M71 98L90 72" stroke="#f0a63a" strokeWidth="11" strokeLinecap="round" /> : <path d="M71 100q14 6 10 20" fill="none" stroke="#f0a63a" strokeWidth="11" strokeLinecap="round" />}
  </g>
)
export const Tizpa = ({ mood = 'happy', head, size = 120 }: { mood?: Mood; head?: boolean; size?: number }) => (
  <svg className="tizpa" viewBox={head ? '6 8 88 84' : '4 8 106 146'} width={size} aria-hidden>{!head && <Body mood={mood} />}<Face mood={mood} /></svg>
)

// ---------- مسیر کوه
const WAY = [[905, 650], [930, 572], [750, 528], [545, 482], [600, 424], [815, 388], [800, 330], [662, 292], [690, 232], [720, 160]] as const
/** منحنی نرم از میان نقطه‌ها، به صورت نقطه‌های ریز تا جای هر ایستگاه با طول مسیر حساب شود. */
const LINE = (() => {
  const out: [number, number][] = []
  for (let i = 0; i < WAY.length - 1; i++) {
    const [a, b, c, d] = [WAY[Math.max(0, i - 1)]!, WAY[i]!, WAY[i + 1]!, WAY[Math.min(WAY.length - 1, i + 2)]!]
    for (let k = 0; k < 14; k++) {
      const t = k / 14, f = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
      out.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])])
    }
  }
  out.push([720, 160])
  return out
})()
const LENGTHS = LINE.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1]! + Math.hypot(p[0] - LINE[i - 1]![0], p[1] - LINE[i - 1]![1]) : 0], [])
const along = (f: number) => LINE[Math.max(0, LENGTHS.findIndex((l) => l >= f * LENGTHS.at(-1)! - 0.01))]!
const PATH = 'M' + LINE.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')

export interface Station { key: string | number; label: string; name: string; color?: string; done: boolean }
const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><rect x="-4" y="-14" width="8" height="24" className="a-trunk" /><path d="M0 -118C20 -80 24 -44 16 -20Q8 -8 0 -8T-16 -20C-24 -44 -20 -80 0 -118Z" className="a-tree" /></g>
const Cloud = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <path transform={`translate(${x} ${y}) scale(${s})`} className="a-cloud" d="M0 40h150a24 24 0 0 0 0 -48q-6 0 -10 2a36 36 0 0 0 -68 -12a28 28 0 0 0 -46 16a21 21 0 0 0 -26 42z" />

/** منظرهٔ صعود. ایستگاه‌های انجام‌شده رنگ می‌گیرند و تیزپا روی آخرین‌شان می‌ایستد. */
export function Trail({ stations, onPick, mood, className = '' }: { stations: Station[]; onPick?: (i: number) => void; mood?: Mood; className?: string }) {
  const id = useId(), n = stations.length, done = stations.filter((s) => s.done).length, last = stations.findLastIndex((s) => s.done), all = n > 0 && done === n
  const spots = useMemo(() => Array.from({ length: n }, (_, i) => along(n === 1 ? 0.5 : 0.1 + (i / (n - 1)) * 0.74)), [n])
  const here = all ? [712, 176] as const : last >= 0 ? spots[last]! : ([980, 624] as const)
  return (
    <svg className={`trail ${className}`} viewBox="430 84 580 556" preserveAspectRatio="xMidYMax meet" role={onPick ? 'group' : 'img'} aria-labelledby={id}>
      <title id={id}>{`مسیر قله، ${fa(done)} از ${fa(n)} ایستگاه طی شده`}</title>
      <g className="a-stars">{[[180, 90], [330, 190], [470, 120], [560, 60], [930, 90], [1100, 200], [1240, 110], [60, 240], [1380, 220], [-160, 130], [1580, 120], [-380, 220], [1800, 210]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={x! % 4 ? 3 : 4.5} />)}</g>
      <circle cx="960" cy="196" r="58" className="a-sun" />
      <Cloud x={190} y={150} /><Cloud x={985} y={218} s={0.6} /><Cloud x={-240} y={250} s={1.2} />
      <path className="a-far" d="M-1000 560L-760 380L-620 450L-420 300L-250 430L-90 340L90 450L250 320L400 440L560 380L900 400L1040 330L1190 440L1350 300L1500 420L1680 330L1850 440L2060 320L2440 520V900H-1000Z" />
      <path className="a-mid" d="M-1000 600L-820 480L-660 540L-480 430L-300 540L-60 440L120 540L300 470L460 560H1000L1130 460L1290 550L1470 430L1660 540L1880 450L2080 540L2440 470V900H-1000Z" />
      <path className="a-main" d="M250 660C400 560 520 400 640 190Q672 140 720 140T800 190C920 400 1040 560 1190 660Z" />
      <path className="a-shade" d="M720 140Q768 140 800 190C920 400 1040 560 1190 660H960C900 520 840 380 766 262Q742 214 720 140Z" />
      <path className="a-snow" d="M604 252L640 190Q672 140 720 140T800 190L836 252L806 236L782 278L750 238L716 290L688 240L652 274L636 242Z" />
      <path className="a-way under" d={PATH} /><path className="a-way" d={PATH} />
      <path className="a-hill" d="M-1000 610Q-700 560 -380 604T300 610T760 616T1240 600T1800 610T2440 590V1000H-1000Z" />
      <Tree x={350} y={616} s={1.1} /><Tree x={420} y={626} s={0.8} /><Tree x={468} y={632} s={0.6} /><Tree x={1040} y={622} s={0.9} /><Tree x={1096} y={618} s={1.2} /><Tree x={1190} y={620} s={0.8} /><Tree x={140} y={618} /><Tree x={60} y={622} s={0.7} /><Tree x={1360} y={616} s={1.1} /><Tree x={1430} y={620} s={0.7} /><Tree x={-160} y={612} s={1.2} /><Tree x={1650} y={616} s={1.2} />
      <g transform="translate(728 150)"><path d="M0 0V-62" className="a-pole" /><path d="M0 -62L44 -48L0 -32Z" className={all ? 'a-flag on' : 'a-flag'} /></g>
      {stations.map((s, i) => { const [x, y] = spots[i]!; return (
        <g key={s.key} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} data-c={s.color} className={s.done ? 'stop done' : 'stop'}
          {...(onPick ? { role: 'button', tabIndex: 0, 'aria-pressed': s.done, 'aria-label': s.name, onClick: () => onPick(i), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i) } } } : { 'aria-hidden': true })}>
          {onPick && <circle r="34" fill="transparent" />}<circle r="23" className="ring" /><circle r="18" className="core" />
          {s.done ? <path d="M-8 0l5.5 6l10 -11" className="ok" /> : <text y="7" textAnchor="middle">{s.label}</text>}
        </g>) })}
      <g className="walker" style={{ transform: `translate(${here[0]}px, ${here[1]}px)` }} aria-hidden><g transform="translate(-34 -100) scale(.56)"><Body mood={mood ?? (all ? 'cheer' : 'happy')} /><Face mood={mood ?? (all ? 'cheer' : 'happy')} /></g></g>
    </svg>
  )
}

/** جشن کوچک؛ با هر تغییر key دوباره پخش می‌شود. */
export const Burst = ({ big }: { big?: boolean }) => <div className={big ? 'burst big' : 'burst'} aria-hidden>{Array.from({ length: big ? 40 : 18 }, (_, i) => <i key={i} style={{ '--x': `${Math.cos(i * 2.4) * (60 + (i % 5) * 34)}px`, '--y': `${Math.sin(i * 2.4) * (50 + (i % 4) * 30) - 90}px`, '--r': `${i * 47}deg`, background: ['#ffc233', '#e4402f', '#12a594', '#2f5be0', '#ff9d8a'][i % 5] } as React.CSSProperties} />)}</div>

const TOWERS = [
  { box: '0 0 100 62', w: '78%', d: 'M32 0H68V9H66C68 37 76 52 96 62H72C70 46 62 36 50 36S30 46 28 62H4C24 52 32 37 34 9H32Z' },
  { box: '0 0 60 140', w: '46%', d: 'M28.6 0h2.8L32 38L45 46L40 62H34L37 128H42L50 140H10L18 128H23L26 62H20L15 46L28 38Z' },
  { box: '0 0 60 160', w: '46%', d: 'M29.3 0H30.700L32 40H36V66H41V92H46V120H51V160H9V130H14V102H19V76H24V50H28Z' },
]
/** هر دقیقه درس، یک متر صعود. */
export function Peaks({ meters }: { meters?: number }) {
  const { lap, top, next } = nextMilestone(meters ?? 0), shown = meters === undefined ? MILESTONES.at(-1)!.m : top
  return (
    <div className="peaks">
      {meters !== undefined && <p className="peaks-sum">{lap > 0 && <b>دماوند رو {fa(lap)} بار فتح کردی! </b>}{money(next.m - top)} متر دیگه تا <b>{next.name}</b></p>}
      <ol>{MILESTONES.map((x, i) => { const t = TOWERS[i], h = Math.round(34 + Math.sqrt(x.m / 5610) * 150); return (
        <li key={x.name} className={shown >= x.m ? 'on' : ''}>
          {t ? <svg viewBox={t.box} height={h} width={t.w} aria-hidden><path className="p-tower" d={t.d} /></svg>
            : <svg viewBox="0 0 100 100" height={h} width="100%" preserveAspectRatio="none" aria-hidden><path className="p-rock" d="M0 100C22 78 36 40 46 9Q50 0 54 9C64 40 78 78 100 100Z" /><path className="p-snow" d="M32.5 45C38 34 42 22 46 9Q50 0 54 9C58 22 62 34 67.5 45L61 39L55 48L49 38L42 49L37 41Z" /></svg>}
          <b>{x.name}</b><span>{money(x.m)} متر</span></li>) })}</ol>
    </div>
  )
}
