export interface CourseLike { term: string; units: number; score: number | null }

/** معدل وزنی بر پایهٔ ۲۰؛ درس بدون نمره حساب نمی‌شود. */
export function average(courses: CourseLike[]): { gpa: number | null; units: number } {
  const graded = courses.filter((c) => c.score !== null && c.units > 0)
  const units = graded.reduce((a, c) => a + c.units, 0)
  if (!units) return { gpa: null, units: 0 }
  return { gpa: Math.round((graded.reduce((a, c) => a + c.score! * c.units, 0) / units) * 100) / 100, units }
}

/** برای رسیدن به معدل هدف، میانگین لازم در واحدهای باقی‌مانده. */
export const neededAverage = (gpa: number, units: number, target: number, remaining: number) =>
  Math.round(((target * (units + remaining) - gpa * units) / remaining) * 100) / 100
