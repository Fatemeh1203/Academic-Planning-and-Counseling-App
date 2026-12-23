import type { Db } from '../db/types.ts'
import type { UserRow } from '../context.ts'
import { isMinor } from './auth.ts'

export interface PostRow { id: string; user_id: string | null; topic: string; kind: string; title: string; body: string; created_at: number; active_at: number; accepted_id: string | null; hidden_at: number | null; deleted_at: number | null }
export interface CommentRow { id: string; post_id: string; parent_id: string | null; reply_to: string | null; user_id: string | null; body: string; created_at: number; hidden_at: number | null; deleted_at: number | null }
export interface Author { nick: string | null; role: string | null }

/** وضعیت شرکت در گفت‌وگو. خواندن برای همه باز است. */
export const standing = (u: UserRow) =>
  u.community_ban_at ? 'banned' as const : isMinor(u) && !u.guardian_consent_at ? 'needs_guardian' as const : !u.nick ? 'needs_nick' as const : 'ok' as const

/** فقط نام مستعار و نقش بیرون می‌رود؛ نام، شماره، مقطع و شناسهٔ کاربر هرگز. */
export const author = (a: Author) => ({ nick: a.nick ?? 'کاربر قبلی', badge: a.role === 'counselor' ? 'مشاور' : a.role === 'admin' ? 'تیم هم‌مسیر' : null })

const THREADS = '(SELECT id FROM posts WHERE user_id = ? UNION SELECT post_id FROM comments WHERE user_id = ? AND deleted_at IS NULL)'
/** نظرهای تازهٔ دیگران در گفت‌وگوهایی که کاربر در آن‌ها بوده. */
export const freshCount = (db: Db, userId: string) => db.get<{ n: number }>(
  `SELECT COUNT(*) AS n FROM comments c JOIN posts p ON p.id = c.post_id LEFT JOIN thread_seen t ON t.post_id = c.post_id AND t.user_id = ?
   WHERE c.post_id IN ${THREADS} AND c.user_id IS NOT ? AND c.deleted_at IS NULL AND c.hidden_at IS NULL AND p.deleted_at IS NULL AND p.hidden_at IS NULL AND c.created_at > COALESCE(t.seen_at, 0)`,
  userId, userId, userId, userId)!.n
export const markSeen = (db: Db, userId: string, postId: string) =>
  db.run('INSERT INTO thread_seen VALUES (?,?,?) ON CONFLICT (user_id, post_id) DO UPDATE SET seen_at = excluded.seen_at', userId, postId, Date.now())

export const erasePost = (db: Db, id: string) => db.run("UPDATE posts SET title='', body='', deleted_at=? WHERE id=?", Date.now(), id)
export function eraseComment(db: Db, id: string) {
  db.run("UPDATE comments SET body='', deleted_at=? WHERE id=?", Date.now(), id)
  db.run('UPDATE posts SET accepted_id=NULL WHERE accepted_id=?', id)
}
/** با حذف حساب، متن همهٔ نوشته‌ها پاک می‌شود؛ پاسخ دیگران به نظرها می‌ماند. */
export function eraseCommunity(db: Db, userId: string) {
  for (const p of db.all<{ id: string }>('SELECT id FROM posts WHERE user_id = ?', userId)) erasePost(db, p.id)
  for (const c of db.all<{ id: string }>('SELECT id FROM comments WHERE user_id = ?', userId)) eraseComment(db, c.id)
}
export function findTarget(db: Db, id: string) {
  const post = db.get<PostRow>('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL', id)
  if (post) return { type: 'posts' as const, userId: post.user_id, postId: post.id, title: post.title, body: post.body, hidden: !!post.hidden_at, open: !post.hidden_at }
  const c = db.get<CommentRow & { ph: number | null; pd: number | null }>('SELECT c.*, p.hidden_at AS ph, p.deleted_at AS pd FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ? AND c.deleted_at IS NULL', id)
  if (c && !c.pd) return { type: 'comments' as const, userId: c.user_id, postId: c.post_id, title: null, body: c.body, hidden: !!c.hidden_at, open: !c.hidden_at && !c.ph }
}
