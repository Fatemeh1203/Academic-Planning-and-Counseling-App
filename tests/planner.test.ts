import { expect, test } from 'vitest'
import { addDays, ageFrom, fromJ, toJ, weekStart, weekdayIndex, tehranToMs, tehranDateOf, tehranMinutesOf } from '../shared/dates.ts'
import { average, neededAverage } from '../shared/gpa.ts'
import { generatePlan } from '../shared/planner.ts'

const from = '2026-12-26' // شنبه
const S = (id: string, weight: number, mastery: number) => ({ id, name: id, weight, mastery })
const base = { exams: [], availability: [200, 200, 200, 200, 200, 200, 0], dayStartMin: 960, from }

test('تقویم شمسی و مرز هفته', () => {
  expect(weekdayIndex(from)).toBe(0)
  expect(weekStart('2027-01-01')).toBe(from)
  expect(toJ('2026-03-21')).toMatchObject({ jy: 1405, jm: 1, jd: 1 })
  expect(fromJ(1405, 1, 1)).toBe('2026-03-21')
  const ms = tehranToMs(from, 30)
  expect([tehranDateOf(ms), tehranMinutesOf(ms)]).toEqual([from, 30])
})
test('سن در ماه تولد کمتر حساب می‌شود', () => {
  const t = fromJ(1405, 6, 10)
  expect([ageFrom(1387, 5, t), ageFrom(1387, 6, t), ageFrom(1387, 7, t)]).toEqual([18, 17, 17])
})
test('درس مهم‌تر و ضعیف‌تر وقت بیشتری می‌گیرد و هیچ درسی جا نمی‌ماند', () => {
  const { blocks, allocations } = generatePlan({ ...base, subjects: [S('a', 5, 1), S('b', 2, 4), S('c', 3, 3)] })
  const n = (id: string) => blocks.filter((b) => b.subjectId === id).length
  expect(n('a')).toBeGreaterThan(n('c'))
  expect(n('c')).toBeGreaterThan(n('b'))
  expect(n('b')).toBeGreaterThan(0)
  expect(allocations.reduce((a, x) => a + x.minutes, 0)).toBe(blocks.length * 50)
})
test('ظرفیت روز، روز خالی و بلوک‌های ثابت رعایت می‌شوند', () => {
  const busy = [{ date: from, startMin: 1000, durationMin: 60 }]
  const { blocks } = generatePlan({ ...base, subjects: [S('a', 3, 3), S('b', 3, 3)], busy })
  expect(blocks.some((b) => b.date === addDays(from, 6))).toBe(false)
  for (const b of blocks) for (const x of [...busy, ...blocks.filter((o) => o !== b)])
    expect(x.date === b.date && b.startMin < x.startMin + x.durationMin && b.startMin + b.durationMin > x.startMin).toBe(false)
  expect(blocks.filter((b) => b.date === from).length * 50 + 60).toBeLessThanOrEqual(200)
})
test('امتحان نزدیک سهم درس را زیاد و روزهای آخر را مرور می‌کند', () => {
  const subjects = [S('a', 3, 3), S('b', 3, 3)]
  const plain = generatePlan({ ...base, subjects }), exam = generatePlan({ ...base, subjects, exams: [{ subjectId: 'b', date: addDays(from, 3), title: 'x' }] })
  const n = (p: typeof plain) => p.blocks.filter((b) => b.subjectId === 'b').length
  expect(n(exam)).toBeGreaterThan(n(plain))
  expect(exam.blocks.filter((b) => b.subjectId === 'b' && b.date === addDays(from, 2)).every((b) => b.kind === 'review')).toBe(true)
})
test('بدون درس یا وقت آزاد، برنامه خالی است', () => {
  expect(generatePlan({ ...base, subjects: [] }).blocks).toEqual([])
  expect(generatePlan({ ...base, subjects: [S('a', 1, 1)], availability: [0, 0, 0, 0, 0, 0, 0] }).blocks).toEqual([])
})
test('معدل', () => {
  expect(average([{ term: '1', units: 3, score: 20 }, { term: '1', units: 1, score: 12 }, { term: '1', units: 3, score: null }])).toEqual({ gpa: 18, units: 4 })
  expect(neededAverage(15, 30, 16, 30)).toBe(17)
})
test('نزدیک امتحان هم یک درس پشت سر هم تکرار نمی‌شود', () => {
  const subjects = [S('a', 5, 2), S('b', 4, 2), S('c', 4, 3), S('d', 2, 4)]
  const { blocks } = generatePlan({ ...base, subjects, availability: [250, 250, 200, 250, 200, 300, 150], exams: [{ subjectId: 'a', date: addDays(from, 4), title: 'x' }] })
  for (let i = 1; i < blocks.length; i++) if (blocks[i]!.date === blocks[i - 1]!.date) expect(blocks[i]!.subjectId).not.toBe(blocks[i - 1]!.subjectId)
})
