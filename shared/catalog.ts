export const LEVELS = {
  g7: 'پایهٔ هفتم', g8: 'پایهٔ هشتم', g9: 'پایهٔ نهم',
  g10: 'پایهٔ دهم', g11: 'پایهٔ یازدهم', g12: 'پایهٔ دوازدهم',
  konkur: 'پشت‌کنکوری',
  bachelor: 'کارشناسی', master: 'کارشناسی ارشد', phd: 'دکتری',
} as const
export type Level = keyof typeof LEVELS
export const LEVEL_IDS = Object.keys(LEVELS) as [Level, ...Level[]]

export const FIELDS = {
  math: 'ریاضی و فیزیک', science: 'علوم تجربی', humanities: 'علوم انسانی', islamic: 'معارف اسلامی',
  technical: 'فنی و حرفه‌ای / کاردانش', art: 'هنر', general: 'عمومی', university: 'رشتهٔ دانشگاهی',
} as const
export type Field = keyof typeof FIELDS
export const FIELD_IDS = Object.keys(FIELDS) as [Field, ...Field[]]

export const isUniversity = (l: string | null) => l === 'bachelor' || l === 'master' || l === 'phd'
export const isMiddle = (l: string | null) => l === 'g7' || l === 'g8' || l === 'g9'

/** وزن‌ها پیشنهاد اولیه‌اند و کاربر می‌تواند تغییرشان دهد؛ ضریب رسمی کنکور نیستند. */
export function suggestedSubjects(level: string | null, field: string | null): { name: string; weight: number }[] {
  const s = (list: [string, number][]) => list.map(([name, weight]) => ({ name, weight }))
  if (isUniversity(level)) return []
  if (isMiddle(level)) return s([['ریاضی', 5], ['علوم', 5], ['فارسی', 3], ['عربی', 3], ['زبان انگلیسی', 3]])
  switch (field) {
    case 'math': return s([['ریاضیات', 5], ['فیزیک', 5], ['شیمی', 4], ['ادبیات فارسی', 2], ['زبان انگلیسی', 2]])
    case 'science': return s([['زیست‌شناسی', 5], ['شیمی', 5], ['فیزیک', 4], ['ریاضی', 4], ['زمین‌شناسی', 1]])
    case 'humanities': return s([['ادبیات اختصاصی', 5], ['عربی', 4], ['ریاضی و آمار', 4], ['فلسفه و منطق', 4], ['علوم اجتماعی', 3]])
    case 'islamic': return s([['عربی', 5], ['اصول عقاید', 4], ['احکام', 4], ['ادبیات فارسی', 3], ['تاریخ اسلام', 3]])
    case 'art': return s([['درک عمومی هنر', 5], ['خلاقیت تصویری', 5], ['ریاضی و فیزیک', 3], ['ادبیات فارسی', 2]])
    default: return s([['ریاضی', 4], ['ادبیات فارسی', 3], ['زبان انگلیسی', 3]])
  }
}

export const SUBJECT_COLORS = ['lajvard', 'firoozeh', 'saffron', 'anar', 'zomorrod', 'banafsh', 'ajori', 'sang'] as const
export type SubjectColor = (typeof SUBJECT_COLORS)[number]

export const BLOCK_KINDS = { study: 'مطالعه', practice: 'تمرین و تست', review: 'مرور' } as const
export type BlockKind = keyof typeof BLOCK_KINDS
