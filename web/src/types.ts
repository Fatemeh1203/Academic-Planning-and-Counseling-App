import type { BlockKind, SubjectColor } from '../../shared/catalog.ts'
export type { Me } from '../../server/services/auth.ts'
export type { Allocation } from '../../shared/planner.ts'
export type { Insight } from '../../shared/insights.ts'
export interface Subject { id: string; name: string; color: SubjectColor; weight: number; mastery: number }
export interface Block { id: string; subjectId: string; date: string; startMin: number; durationMin: number; kind: BlockKind; note: string; done: boolean; auto: boolean }
export interface Exam { id: string; subjectId: string | null; title: string; date: string }
export interface Course { id: string; term: string; name: string; units: number; score: number | null }
export interface Report {
  streak: number
  /** دقیقه‌های انجام‌شده از ابتدا؛ هر دقیقه یک متر صعود. */
  climbed: number
  byDay: { date: string; planned: number; done: number; focus: number }[]
  bySubject: { id: string; name: string; color: string; mastery: number; planned: number; done: number }[]
}
export interface Message { id: string; fromStudent: boolean; body: string; createdAt: number; read: boolean }
export interface Slot { id: string; startsAt: number; durationMin: number; booked: boolean; done: boolean; meetingUrl: string | null; topic: string | null; note?: string | null; studentId?: string | null; studentName?: string | null }
export interface PublicConfig { demo: boolean; prices: { plus: number; pro: number } }
