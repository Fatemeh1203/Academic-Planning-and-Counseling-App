export type PlanId = 'free' | 'plus' | 'pro'

export interface Entitlements {
  maxSubjects: number
  maxUpcomingExams: number
  /** null یعنی نامحدود */
  autoPlansPerMonth: number | null
  reportDays: number
  insights: boolean
  chat: boolean
  sessionsPerPeriod: number
}

/** تنها منبع حقیقت برای دسترسی پلن‌ها؛ سرور همین را اجرا می‌کند و رابط کاربری فقط نمایش می‌دهد. */
export const ENTITLEMENTS: Record<PlanId, Entitlements> = {
  free: { maxSubjects: 5, maxUpcomingExams: 3, autoPlansPerMonth: 1, reportDays: 7, insights: false, chat: false, sessionsPerPeriod: 0 },
  plus: { maxSubjects: 30, maxUpcomingExams: 50, autoPlansPerMonth: null, reportDays: 90, insights: true, chat: false, sessionsPerPeriod: 0 },
  pro: { maxSubjects: 30, maxUpcomingExams: 50, autoPlansPerMonth: null, reportDays: 90, insights: true, chat: true, sessionsPerPeriod: 2 },
}

export const PLAN_RANK: Record<PlanId, number> = { free: 0, plus: 1, pro: 2 }
export const PERIOD_DAYS = 30

export const PLAN_COPY: Record<PlanId, { name: string; line: string; features: string[] }> = {
  free: {
    name: 'شروع',
    line: 'برای اینکه همین امروز راه بیفتی',
    features: ['برنامهٔ هفتگی با ۵ درس', 'ماهی یک بار چیدن خودکار هفته', 'صعود روزانه با تیزپا', 'کارگاه کد و هوش مصنوعی با بقیهٔ بچه‌ها', 'تایمر تمرکز و محاسبهٔ معدل', 'گزارش ۷ روز اخیر'],
  },
  plus: {
    name: 'همراه',
    line: 'برای وقتی که دیگه جدی شدی',
    features: ['همهٔ امکانات شروع', 'چیدن خودکار هفته، هر چند بار که بخوای', 'تا ۳۰ درس و ۵۰ امتحان', 'گزارش ۹۰ روزه', 'هر هفته می‌بینی کجا عقبی و چی رو عوض کنی'],
  },
  pro: {
    name: 'مشاور',
    line: 'برای وقتی که یه آدم واقعی کنارت می‌خوای',
    features: ['همهٔ امکانات همراه', 'یک مشاور ثابت برای خودت', 'گفت‌وگو با مشاور داخل اپ', '۲ جلسهٔ مشاوره در هر ۳۰ روز', 'بررسی پیشرفتت توسط مشاور، فقط با اجازهٔ خودت'],
  },
}
