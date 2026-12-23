import { Hono } from 'hono'
import { z } from 'zod'
import { hasContactInfo, HIDE_AFTER, nickKey, POST_KIND_IDS, REPORT_IDS, STEP_IDS, TOPIC_IDS } from '../../shared/community.ts'
import type { AppEnv, Deps, UserRow } from '../context.ts'
import { AppError, badInput, notFound } from '../lib/errors.ts'
import { body, id, param, text } from '../lib/http.ts'
import { audit } from '../services/audit.ts'
import { author, eraseComment, erasePost, findTarget, freshCount, markSeen, standing, type Author, type CommentRow, type PostRow } from '../services/community.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR, PAGE = 20
const NO_CONTACT = 'برای امنیت خودت و بقیه، شماره، ایمیل، آیدی و لینک پیام‌رسان اینجا نذار.'
const safeText = (max: number, label: string) => text(max, label).refine((s) => !hasContactInfo(s), NO_CONTACT)
const RESERVED = ['مدیر', 'ادمین', 'مشاور', 'پشتیبان', 'هممسیر', 'تیزپا', 'admin', 'support', 'moderator']
const LIVE = 'deleted_at IS NULL AND hidden_at IS NULL'

/** کارگاه: گفت‌وگوی عمومی دربارهٔ برنامه‌نویسی و هوش مصنوعی. پیام خصوصی عمداً وجود ندارد. */
export function communityRoutes(deps: Deps) {
  const { db, limiter } = deps
  const app = new Hono<AppEnv>()

  const canWrite = (u: UserRow) => {
    const s = standing(u)
    if (s === 'banned') throw new AppError(403, 'banned', 'نوشتن در کارگاه برای این حساب بسته شده.')
    if (s === 'needs_guardian') throw new AppError(403, 'needs_guardian', 'برای نوشتن در کارگاه رضایت پدر، مادر یا سرپرست لازمه. خوندن آزاده.')
    if (s === 'needs_nick') throw new AppError(403, 'needs_nick', 'اول یه نام مستعار انتخاب کن.')
  }
  const livePost = (pid: string) => {
    const p = db.get<PostRow>(`SELECT * FROM posts WHERE id = ? AND ${LIVE}`, pid)
    if (!p) throw notFound()
    return p
  }

  app.get('/me', (c) => c.json({ nick: c.var.user.nick, standing: standing(c.var.user), fresh: freshCount(db, c.var.user.id) }))
  app.put('/nick', async (c) => {
    const u = c.var.user
    const b = await body(c, z.object({
      nick: safeText(20, 'نام مستعار').refine((s) => /^[\p{L}\p{M}\p{N}_ \u200c]{3,20}$/u.test(s), 'نام مستعار ۳ تا ۲۰ حرف، عدد یا فاصله باشه.'),
      acceptRules: z.literal(true, 'اول قانون‌های کارگاه رو بپذیر.'),
    }))
    if (standing(u) === 'banned' || standing(u) === 'needs_guardian') canWrite(u)
    limiter.take(`nick:${u.id}`, 5, DAY)
    const key = nickKey(b.nick)
    if (key.length < 3) throw badInput('نام مستعار دست‌کم ۳ حرف باشه.')
    if (u.role === 'student') {
      if (RESERVED.some((r) => key.includes(r))) throw badInput('این نام با نقش‌های اپ اشتباه گرفته می‌شه. یکی دیگه انتخاب کن.')
      if (key === nickKey(u.name)) throw badInput('این اسم واقعی خودته. برای امنیتت یه نام مستعار بذار.')
    }
    if (db.get('SELECT 1 AS x FROM users WHERE nick_key = ? AND id <> ?', key, u.id)) throw badInput('این نام رو یکی دیگه برداشته.')
    db.run('UPDATE users SET nick = ?, nick_key = ? WHERE id = ?', b.nick, key, u.id)
    return c.json({ ok: true })
  })

  // ---- نوشته‌ها
  app.get('/posts', (c) => {
    const u = c.var.user, topic = c.req.query('topic') ?? '', q = (c.req.query('q') ?? '').trim().slice(0, 60), before = Number(c.req.query('before')) || Number.MAX_SAFE_INTEGER
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`, mine = c.req.query('mine') === '1' ? 1 : 0
    const rows = db.all<PostRow & Author & { comments: number; votes: number; voted: number; fresh: number }>(
      `SELECT p.*, u.nick, u.role,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL AND c.hidden_at IS NULL) AS comments,
        (SELECT COUNT(*) FROM votes v WHERE v.target_id = p.id) AS votes,
        EXISTS (SELECT 1 FROM votes v WHERE v.target_id = p.id AND v.user_id = ?1) AS voted,
        CASE WHEN p.user_id = ?1 OR EXISTS (SELECT 1 FROM comments c WHERE c.post_id = p.id AND c.user_id = ?1 AND c.deleted_at IS NULL) THEN
          (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.user_id IS NOT ?1 AND c.deleted_at IS NULL AND c.hidden_at IS NULL AND c.created_at > COALESCE((SELECT seen_at FROM thread_seen t WHERE t.post_id = p.id AND t.user_id = ?1), 0)) ELSE 0 END AS fresh
       FROM posts p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.deleted_at IS NULL AND p.hidden_at IS NULL AND p.active_at < ?2 AND (?3 = '' OR p.topic = ?3) AND (?4 = '' OR p.title LIKE ?5 ESCAPE '\\' OR p.body LIKE ?5 ESCAPE '\\')
         AND (?6 = 0 OR p.user_id = ?1 OR EXISTS (SELECT 1 FROM comments c WHERE c.post_id = p.id AND c.user_id = ?1 AND c.deleted_at IS NULL))
       ORDER BY p.active_at DESC LIMIT ${PAGE + 1}`, u.id, before, topic, q, like, mine)
    return c.json({
      next: rows.length > PAGE ? rows[PAGE - 1]!.active_at : null,
      posts: rows.slice(0, PAGE).map((p) => ({
        id: p.id, topic: p.topic, kind: p.kind, title: p.title, excerpt: p.body.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`/g, '').replace(/\s+/g, ' ').trim().slice(0, 160),
        author: author(p), mine: p.user_id === u.id, createdAt: p.created_at, comments: p.comments, votes: p.votes, voted: !!p.voted, solved: !!p.accepted_id, fresh: p.fresh,
      })),
    })
  })
  app.post('/posts', async (c) => {
    const u = c.var.user
    canWrite(u)
    const b = await body(c, z.object({ topic: z.enum(TOPIC_IDS), kind: z.enum(POST_KIND_IDS), title: safeText(100, 'عنوان'), body: safeText(5000, 'متن') }))
    limiter.take(`post:${u.id}`, 10, DAY)
    const pid = crypto.randomUUID(), now = Date.now()
    db.run('INSERT INTO posts (id,user_id,topic,kind,title,body,created_at,active_at) VALUES (?,?,?,?,?,?,?,?)', pid, u.id, b.topic, b.kind, b.title, b.body, now, now)
    return c.json({ id: pid })
  })
  app.get('/posts/:id', (c) => {
    const u = c.var.user, p = livePost(param(c))
    markSeen(db, u.id, p.id)
    const who = db.get<Author>('SELECT nick, role FROM users WHERE id = ?', p.user_id) ?? { nick: null, role: null }
    const votes = (t: string) => ({ votes: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM votes WHERE target_id = ?', t)!.n, voted: !!db.get('SELECT 1 AS x FROM votes WHERE target_id = ? AND user_id = ?', t, u.id) })
    const rows = db.all<CommentRow & Author & { reply_nick: string | null }>(
      'SELECT c.*, u.nick, u.role, ru.nick AS reply_nick FROM comments c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN comments r ON r.id = c.reply_to LEFT JOIN users ru ON ru.id = r.user_id WHERE c.post_id = ? ORDER BY c.created_at LIMIT 500', p.id)
    const gone = (x: CommentRow) => (x.deleted_at ? 'deleted' as const : x.hidden_at ? 'hidden' as const : null)
    return c.json({
      id: p.id, topic: p.topic, kind: p.kind, title: p.title, body: p.body, author: author(who), mine: p.user_id === u.id, createdAt: p.created_at, acceptedId: p.accepted_id, ...votes(p.id),
      // نظر پاک‌شده فقط وقتی می‌ماند که کسی به آن پاسخ داده باشد.
      comments: rows.filter((x) => !gone(x) || rows.some((r) => r.parent_id === x.id && !gone(r))).map((x) => {
        const g = gone(x)
        return { id: x.id, parentId: x.parent_id, gone: g, body: g ? '' : x.body, author: g ? null : author(x), replyTo: x.reply_to !== x.parent_id ? x.reply_nick : null, mine: !g && x.user_id === u.id, createdAt: x.created_at, ...votes(x.id) }
      }),
    })
  })
  app.delete('/posts/:id', (c) => {
    const p = livePost(param(c))
    if (p.user_id !== c.var.user.id) throw notFound()
    erasePost(db, p.id)
    return c.json({ ok: true })
  })

  // ---- نظر و پاسخ
  app.post('/posts/:id/comments', async (c) => {
    const u = c.var.user
    canWrite(u)
    const p = livePost(param(c)), b = await body(c, z.object({ body: safeText(3000, 'نظر'), replyTo: id.nullable().default(null) }))
    const to = b.replyTo ? db.get<CommentRow>(`SELECT * FROM comments WHERE id = ? AND post_id = ? AND ${LIVE}`, b.replyTo, p.id) : null
    if (b.replyTo && !to) throw badInput('نظری که می‌خواستی جوابش رو بدی دیگه نیست.')
    limiter.take(`comment:${u.id}`, 30, HOUR)
    const cid = crypto.randomUUID(), now = Date.now()
    db.tx(() => {
      // پاسخ‌ها یک لایه‌اند؛ پاسخ به پاسخ زیر همان نظر اصلی می‌نشیند.
      db.run('INSERT INTO comments (id,post_id,parent_id,reply_to,user_id,body,created_at) VALUES (?,?,?,?,?,?,?)', cid, p.id, to ? to.parent_id ?? to.id : null, to?.id ?? null, u.id, b.body, now)
      db.run('UPDATE posts SET active_at = ? WHERE id = ?', now, p.id)
      markSeen(db, u.id, p.id)
    })
    return c.json({ id: cid })
  })
  app.delete('/comments/:id', (c) => {
    const cid = param(c)
    if (!db.get('SELECT 1 AS x FROM comments WHERE id = ? AND user_id = ? AND deleted_at IS NULL', cid, c.var.user.id)) throw notFound()
    eraseComment(db, cid)
    return c.json({ ok: true })
  })
  app.post('/posts/:id/accept', async (c) => {
    const p = livePost(param(c)), b = await body(c, z.object({ commentId: id.nullable() }))
    if (p.user_id !== c.var.user.id || p.kind !== 'question') throw notFound()
    if (b.commentId && !db.get(`SELECT 1 AS x FROM comments WHERE id = ? AND post_id = ? AND ${LIVE}`, b.commentId, p.id)) throw notFound()
    db.run('UPDATE posts SET accepted_id = ? WHERE id = ?', b.commentId, p.id)
    return c.json({ ok: true })
  })
  app.post('/vote', async (c) => {
    const u = c.var.user, b = await body(c, z.object({ id, on: z.boolean() })), t = findTarget(db, b.id)
    if (!t?.open) throw notFound()
    if (t.userId === u.id) throw badInput('به نوشتهٔ خودت نمی‌تونی رأی بدی.')
    limiter.take(`vote:${u.id}`, 120, HOUR)
    if (b.on) db.run('INSERT OR IGNORE INTO votes (user_id, target_id) VALUES (?,?)', u.id, b.id)
    else db.run('DELETE FROM votes WHERE user_id = ? AND target_id = ?', u.id, b.id)
    return c.json({ ok: true })
  })
  app.post('/report', async (c) => {
    const u = c.var.user, b = await body(c, z.object({ id, reason: z.enum(REPORT_IDS) })), t = findTarget(db, b.id)
    if (!t?.open || t.userId === u.id) throw notFound()
    limiter.take(`report:${u.id}`, 10, DAY)
    db.tx(() => {
      db.run('INSERT OR IGNORE INTO reports (id,user_id,target_id,reason,created_at) VALUES (?,?,?,?,?)', crypto.randomUUID(), u.id, b.id, b.reason, Date.now())
      if (db.get<{ n: number }>('SELECT COUNT(*) AS n FROM reports WHERE target_id = ? AND resolved_at IS NULL', b.id)!.n >= HIDE_AFTER) db.run(`UPDATE ${t.type} SET hidden_at = ? WHERE id = ? AND hidden_at IS NULL`, Date.now(), b.id)
    })
    return c.json({ ok: true })
  })

  // ---- قدم‌های مسیر یادگیری
  app.get('/steps', (c) => c.json(db.all<{ s: string }>('SELECT step_id AS s FROM track_steps WHERE user_id = ?', c.var.user.id).map((r) => r.s)))
  app.put('/steps/:step', async (c) => {
    const step = c.req.param('step'), b = await body(c, z.object({ done: z.boolean() }))
    if (!STEP_IDS.includes(step)) throw notFound()
    if (b.done) db.run('INSERT OR IGNORE INTO track_steps VALUES (?,?,?)', c.var.user.id, step, Date.now())
    else db.run('DELETE FROM track_steps WHERE user_id = ? AND step_id = ?', c.var.user.id, step)
    return c.json({ ok: true })
  })
  return app
}

/** بررسی گزارش‌ها توسط مدیر. نویسنده فقط با نام مستعار دیده می‌شود. */
export function moderationRoutes(deps: Deps) {
  const { db } = deps
  const app = new Hono<AppEnv>()
  app.get('/', (c) => {
    const open = db.all<{ target_id: string; n: number; reasons: string; at: number }>('SELECT target_id, COUNT(*) AS n, GROUP_CONCAT(DISTINCT reason) AS reasons, MIN(created_at) AS at FROM reports WHERE resolved_at IS NULL GROUP BY target_id ORDER BY n DESC, at LIMIT 100')
    return c.json(open.flatMap((r) => {
      const t = findTarget(db, r.target_id)
      if (!t) return []
      const who = db.get<Author & { community_ban_at: number | null }>('SELECT nick, role, community_ban_at FROM users WHERE id = ?', t.userId)
      return [{ id: r.target_id, postId: t.postId, title: t.title, body: t.body, hidden: t.hidden, author: author(who ?? { nick: null, role: null }), banned: !!who?.community_ban_at, count: r.n, reasons: r.reasons.split(','), at: r.at }]
    }))
  })
  app.post('/:id', async (c) => {
    const tid = param(c), b = await body(c, z.object({ action: z.enum(['keep', 'remove', 'ban']) })), t = findTarget(db, tid)
    if (!t) throw notFound()
    db.tx(() => {
      db.run(`UPDATE ${t.type} SET hidden_at = ? WHERE id = ?`, b.action === 'keep' ? null : Date.now(), tid)
      if (t.type === 'comments' && b.action !== 'keep') db.run('UPDATE posts SET accepted_id = NULL WHERE accepted_id = ?', tid)
      if (b.action === 'ban' && t.userId) db.run("UPDATE users SET community_ban_at = ? WHERE id = ? AND role = 'student'", Date.now(), t.userId)
      db.run('UPDATE reports SET resolved_at = ? WHERE target_id = ? AND resolved_at IS NULL', Date.now(), tid)
      audit(db, c.var.user.id, `community.${b.action}`, b.action === 'ban' ? t.userId : null, deps.getIp(c))
    })
    return c.json({ ok: true })
  })
  return app
}
