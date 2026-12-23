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
    line: 'برای نظم دادن به هفته',
    features: ['برنامهٔ هفتگی دستی با ۵ درس', 'یک برنامهٔ خودکار در ماه', 'تایمر تمرکز', 'محاسبهٔ معدل', 'گزارش ۷ روز اخیر'],
  },
  plus: {
    name: 'همراه',
    line: 'برای کسی که جدی می‌خواند',
    features: ['همهٔ امکانات شروع', 'برنامهٔ خودکار نامحدود', 'درس و امتحان بیشتر', 'گزارش ۹۰ روزه', 'تحلیل نقاط ضعف و پیشنهاد هفتگی'],
  },
  pro: {
    name: 'مشاور',
    line: 'برای کسی که همراه انسانی می‌خواهد',
    features: ['همهٔ امکانات همراه', 'مشاور اختصاصی', 'گفت‌وگو با مشاور', '۲ جلسهٔ مشاوره در هر دوره', 'بررسی پیشرفت توسط مشاور، با اجازهٔ شما'],
  },
}
