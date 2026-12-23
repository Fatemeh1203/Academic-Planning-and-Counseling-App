import { toLatinDigits } from './dates.ts'

export const TOPICS = { python: 'پایتون', web: 'ساخت وب', data: 'داده و یادگیری ماشین', ai: 'هوش مصنوعی مولد', career: 'مسیر و انگیزه' } as const
export type Topic = keyof typeof TOPICS
export const TOPIC_IDS = Object.keys(TOPICS) as [Topic, ...Topic[]]
export const TOPIC_COLORS: Record<Topic, string> = { python: 'lajvard', web: 'ajori', data: 'zomorrod', ai: 'banafsh', career: 'firoozeh' }
export const POST_KINDS = { question: 'سؤال', project: 'پروژه', talk: 'گپ' } as const
export type PostKind = keyof typeof POST_KINDS
export const POST_KIND_IDS = Object.keys(POST_KINDS) as [PostKind, ...PostKind[]]
export const REPORT_REASONS = { rude: 'توهین یا آزار', contact: 'درخواست شماره یا قرار بیرون از اپ', spam: 'تبلیغ یا مزاحمت', harmful: 'محتوای خطرناک یا نامناسب', other: 'چیز دیگه' } as const
export type ReportReason = keyof typeof REPORT_REASONS
export const REPORT_IDS = Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]
/** با این تعداد گزارش از افراد مختلف، نوشته تا بررسی مدیر پنهان می‌شود. */
export const HIDE_AFTER = 3

export const RULES = ['شماره، آیدی، نشانی و اسم مدرسه‌ات رو ننویس و از کسی هم نپرس.', 'به کد و سؤال نقد کن، نه به آدم‌ها. سؤال «ساده» نداریم.', 'اگه کسی خواست بیرون از اینجا باهات حرف بزنه، نرو و گزارشش کن.']

const withoutCode = (s: string) => s.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`[^`\n]*`/g, ' ')
/** راه تماس شخصی. شماره و لینک پیام‌رسان همه‌جا بررسی می‌شود؛ «@» داخل کد آزاد است چون در پایتون معنا دارد. */
export function hasContactInfo(raw: string) {
  const s = toLatinDigits(raw).toLowerCase(), prose = withoutCode(s)
  return /(?:\+|00)?98[\s\-_.]*9(?:[\s\-_.]*\d){9}|(?<!\d)0[\s\-_.]*9(?:[\s\-_.]*\d){9}/.test(s)
    || /(?:t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|instagram\.com|instagr\.am|ble\.ir|eitaa\.com|rubika\.ir|splus\.ir|discord\.gg)\//.test(s)
    || /[\w.+-]+@(?!example\.(?:com|org|net)\b)[\w-]+\.[a-z]{2,}/.test(s)
    || /(?:^|[^\w@])@[a-z][\w.]{3,}/.test(prose)
}
/** برای یکتا بودن نام مستعار: نیم‌فاصله، فاصله، حروف عربی و بزرگی حروف نادیده گرفته می‌شود. */
export const nickKey = (s: string) => toLatinDigits(s).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s_\u200c]/g, '')

/** قدم‌ها روی کامپیوتر خود کاربر انجام می‌شوند و به حساب هیچ سرویس خارجی وابسته نیستند. */
export interface Step { id: string; title: string; learn: string; build: string }
export interface Track { id: Exclude<Topic, 'career'>; name: string; line: string; steps: Step[] }
export const TRACKS: Track[] = [
  { id: 'python', name: 'پایتون از صفر', line: 'هیچی بلد نیستی؟ دقیقاً از همین‌جا شروع کن.', steps: [
    { id: 'py1', title: 'اولین برنامه', learn: 'متغیر، ورودی و خروجی', build: 'برنامه‌ای که اسم و سال تولد رو بپرسه و سن رو بگه.' },
    { id: 'py2', title: 'تصمیم و تکرار', learn: 'شرط با if و تکرار با while و for', build: 'بازی حدس عدد با راهنمای «بالاتر» و «پایین‌تر».' },
    { id: 'py3', title: 'نگه داشتن اطلاعات', learn: 'لیست و دیکشنری', build: 'دفترچهٔ نمره‌ها که معدلت رو حساب کنه.' },
    { id: 'py4', title: 'تکه‌تکه کردن مسئله', learn: 'تابع، ورودی و مقدار برگشتی', build: 'همون دفترچهٔ نمره، این بار با چند تابع مرتب.' },
    { id: 'py5', title: 'کار با فایل', learn: 'خوندن، نوشتن و خطاها', build: 'دفترچه‌ای که با بستن برنامه چیزی یادش نره.' },
    { id: 'py6', title: 'اولین پروژهٔ واقعی', learn: 'خوندن کد بقیه و کنار هم گذاشتن همه‌چیز', build: 'یه آزمون چهارگزینه‌ای از درس خودت که امتیاز هم بده.' },
  ] },
  { id: 'web', name: 'ساخت وب', line: 'چیزی بساز که دوستت هم بتونه بازش کنه.', steps: [
    { id: 'web1', title: 'اسکلت صفحه', learn: 'HTML: تیتر، متن، عکس و لینک', build: 'صفحهٔ معرفی یه کتاب یا بازی که دوستش داری.' },
    { id: 'web2', title: 'رنگ و چیدمان', learn: 'CSS: رنگ، فاصله و flex', build: 'همون صفحه، راست‌به‌چپ و خوش‌ظاهر روی موبایل.' },
    { id: 'web3', title: 'جون دادن به صفحه', learn: 'جاوااسکریپت: متغیر، تابع و کلیک', build: 'دکمه‌ای که حالت شب و روز صفحه رو عوض کنه.' },
    { id: 'web4', title: 'فهرست زنده', learn: 'آرایه و ساختن عنصر با کد', build: 'فهرست کارهای روزانه با تیک و حذف.' },
    { id: 'web5', title: 'یادش بمونه', learn: 'localStorage و JSON', build: 'فهرستی که با بستن مرورگر پاک نشه.' },
    { id: 'web6', title: 'پروژهٔ آخر', learn: 'مرتب کردن کد و پیدا کردن ایراد', build: 'یه تایمر درس‌خوندن که خودت واقعاً ازش استفاده کنی.' },
  ] },
  { id: 'data', name: 'داده و یادگیری ماشین', line: 'به داده یاد بده جواب بده. اول پایتون رو بلد باش.', steps: [
    { id: 'ml1', title: 'رفیق شدن با جدول', learn: 'pandas: خوندن فایل، فیلتر و میانگین', build: 'ساعت‌های مطالعهٔ یک هفته‌ات رو بنویس و تحلیل کن.' },
    { id: 'ml2', title: 'دیدن داده', learn: 'نمودار با matplotlib', build: 'نموداری که نشون بده کدوم روزها بهتر خوندی.' },
    { id: 'ml3', title: 'اولین مدل', learn: 'جدا کردن دادهٔ آموزش و آزمون، رگرسیون خطی', build: 'پیش‌بینی قیمت خونه با یه دادهٔ آمادهٔ scikit-learn.' },
    { id: 'ml4', title: 'دسته‌بندی', learn: 'درخت تصمیم و دقت مدل', build: 'تشخیص نوع گل زنبق با دادهٔ معروف iris.' },
    { id: 'ml5', title: 'وقتی مدل حفظ می‌کنه', learn: 'بیش‌برازش و راه‌های کم کردنش', build: 'عمق درخت رو کم و زیاد کن و دقت آموزش و آزمون رو کنار هم بکش.' },
    { id: 'ml6', title: 'شبکهٔ عصبی', learn: 'نورون، لایه و آموزش', build: 'تشخیص رقم دست‌نویس با دادهٔ digits و MLPClassifier.' },
  ] },
  { id: 'ai', name: 'هوش مصنوعی مولد', line: 'از «یه چیزی پرسیدم» برس به «می‌دونم چی می‌پرسم و چرا».', steps: [
    { id: 'ai1', title: 'پشت پرده چه خبره', learn: 'توکن، پیش‌بینی کلمهٔ بعدی و چرا گاهی از خودش درمیاره', build: 'با پایتون یه پیش‌بینی‌کنندهٔ کلمهٔ بعد از روی یه متن بساز.' },
    { id: 'ai2', title: 'درست پرسیدن', learn: 'نقش، زمینه، مثال و شکل جواب', build: 'یه درخواست بد رو سه بار بازنویسی کن و فرقش رو توضیح بده.' },
    { id: 'ai3', title: 'اعتماد نکن، بررسی کن', learn: 'خطا، سوگیری و پیدا کردن منبع', build: 'سه تا ادعای یک متن رو با کتاب درسی مقایسه کن.' },
    { id: 'ai4', title: 'معنی به شکل عدد', learn: 'بردار، شباهت و جست‌وجوی معنایی', build: 'با TfidfVectorizer شبیه‌ترین یادداشتت به یه سؤال رو پیدا کن.' },
    { id: 'ai5', title: 'جواب از روی سند خودت', learn: 'ایدهٔ RAG: اول پیدا کن، بعد جواب بده', build: 'بخش «پیدا کردن» رو روی جزوهٔ خودت بساز.' },
    { id: 'ai6', title: 'استفادهٔ درست', learn: 'حریم خصوصی، تقلب و مرز کمک گرفتن', build: 'قانون شخصی‌ات برای استفاده از هوش مصنوعی تو درس رو بنویس.' },
  ] },
]
export const STEP_IDS = TRACKS.flatMap((t) => t.steps.map((s) => s.id))

/** هر هفته یکی، به ترتیب و برای همه یکسان. */
export const CHALLENGES: { title: string; text: string; topic: Topic }[] = [
  { title: 'وارونه‌ساز جمله', topic: 'python', text: 'برنامه‌ای بنویس که ترتیب کلمه‌های یه جمله رو برعکس کنه. «من درس می‌خونم» بشه «می‌خونم درس من». بدون reverse آماده!' },
  { title: 'سنگ، کاغذ، قیچی', topic: 'python', text: 'نسخه‌ای بنویس که حرکت‌های قبلی تو رو ببینه و سعی کنه حرکت بعدی‌ات رو حدس بزنه.' },
  { title: 'دکمهٔ فراری', topic: 'web', text: 'دکمه‌ای بساز که هر بار نشانگر بهش نزدیک می‌شه جاش عوض بشه.' },
  { title: 'پرتکرارترین کلمه', topic: 'data', text: 'یه صفحه از کتاب درسی‌ات رو تایپ کن و پنج کلمهٔ پرتکرارش رو پیدا کن. «و» و «از» حساب نیست.' },
  { title: 'فیزبازِ فارسی', topic: 'python', text: 'از ۱ تا ۱۰۰ بشمار: مضرب ۳ «هم»، مضرب ۵ «مسیر» و مضرب هر دو «هم‌مسیر». کوتاه‌ترین کد خوانا برنده است.' },
  { title: 'سؤال بد، سؤال خوب', topic: 'ai', text: 'یه درخواست مبهم برای هوش مصنوعی بنویس، بعد نسخهٔ خوبش رو. بگو دقیقاً چی رو عوض کردی و چرا.' },
  { title: 'کارت معرفی', topic: 'web', text: 'با کمتر از ۴۰ خط CSS یه کارت معرفی برای شخصیت داستانی محبوبت بساز.' },
  { title: 'پیش‌بینی تکلیف', topic: 'data', text: 'یک هفته زمان واقعی تکلیف‌هات رو کنار زمانی که حدس می‌زدی بنویس. میانگین خطات چقدر شد؟' },
]
export const challengeOf = (weekStartDate: string) => CHALLENGES[Math.floor(Date.parse(weekStartDate) / 604_800_000) % CHALLENGES.length]!
