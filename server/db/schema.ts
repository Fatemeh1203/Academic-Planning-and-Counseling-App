import type { Db } from './types.ts'

/** هر مهاجرت یک بار و به ترتیب اجرا می‌شود؛ مهاجرت منتشرشده را ویرایش نکنید، یکی تازه اضافه کنید. */
const MIGRATIONS = [
  `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  mobile TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','counselor','admin')),
  birth_year INTEGER, birth_month INTEGER,
  level TEXT, field TEXT,
  availability TEXT NOT NULL DEFAULT '[240,240,240,240,240,300,180]',
  day_start_min INTEGER NOT NULL DEFAULT 960,
  guardian_mobile TEXT, guardian_consent_at INTEGER,
  counselor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  share_progress INTEGER NOT NULL DEFAULT 0,
  onboarded_at INTEGER, disabled_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX users_counselor ON users(counselor_id);
CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE otps (
  id TEXT PRIMARY KEY, mobile TEXT NOT NULL, purpose TEXT NOT NULL, code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE INDEX otps_lookup ON otps(mobile, purpose, created_at);
CREATE TABLE subjects (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, color TEXT NOT NULL, weight INTEGER NOT NULL CHECK (weight BETWEEN 1 AND 5),
  mastery INTEGER NOT NULL CHECK (mastery BETWEEN 1 AND 5), created_at INTEGER NOT NULL
);
CREATE INDEX subjects_user ON subjects(user_id);
CREATE TABLE blocks (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  date TEXT NOT NULL, start_min INTEGER NOT NULL, duration_min INTEGER NOT NULL,
  kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'manual', done_at INTEGER
);
CREATE INDEX blocks_user_date ON blocks(user_id, date);
CREATE TABLE exams (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL, title TEXT NOT NULL, date TEXT NOT NULL
);
CREATE INDEX exams_user_date ON exams(user_id, date);
CREATE TABLE focus_sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL, date TEXT NOT NULL, minutes INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX focus_user_date ON focus_sessions(user_id, date);
CREATE TABLE courses (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term TEXT NOT NULL, name TEXT NOT NULL, units REAL NOT NULL, score REAL, created_at INTEGER NOT NULL
);
CREATE INDEX courses_user ON courses(user_id);
CREATE TABLE auto_runs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
CREATE INDEX auto_runs_user ON auto_runs(user_id, created_at);
CREATE TABLE plans (id TEXT PRIMARY KEY, price_toman INTEGER NOT NULL CHECK (price_toman >= 1000));
INSERT INTO plans VALUES ('plus', 149000), ('pro', 690000);
CREATE TABLE payments (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, plan_id TEXT NOT NULL,
  amount_toman INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','superseded')),
  gateway TEXT NOT NULL, authority TEXT UNIQUE, ref_id TEXT, created_at INTEGER NOT NULL, paid_at INTEGER
);
CREATE INDEX payments_user ON payments(user_id, created_at);
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan_id TEXT NOT NULL,
  starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, payment_id TEXT UNIQUE REFERENCES payments(id), value_toman INTEGER NOT NULL
);
CREATE INDEX subscriptions_user ON subscriptions(user_id, ends_at);
CREATE TABLE slots (
  id TEXT PRIMARY KEY, counselor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at INTEGER NOT NULL, duration_min INTEGER NOT NULL,
  student_id TEXT REFERENCES users(id) ON DELETE SET NULL, booked_at INTEGER,
  topic_enc TEXT, meeting_url TEXT, note_enc TEXT, done_at INTEGER,
  UNIQUE (counselor_id, starts_at)
);
CREATE INDEX slots_student ON slots(student_id, starts_at);
CREATE TABLE messages (
  id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  counselor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  from_student INTEGER NOT NULL, body_enc TEXT NOT NULL, created_at INTEGER NOT NULL, read_at INTEGER
);
CREATE INDEX messages_thread ON messages(student_id, counselor_id, created_at);
CREATE TABLE audit_log (
  id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, target TEXT, ip TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX audit_time ON audit_log(created_at);
`,
  `
ALTER TABLE users ADD COLUMN nick TEXT;
ALTER TABLE users ADD COLUMN nick_key TEXT;
ALTER TABLE users ADD COLUMN community_ban_at INTEGER;
CREATE UNIQUE INDEX users_nick ON users(nick_key);
CREATE TABLE posts (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  topic TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, active_at INTEGER NOT NULL, accepted_id TEXT, hidden_at INTEGER, deleted_at INTEGER
);
CREATE INDEX posts_active ON posts(active_at);
CREATE INDEX posts_user ON posts(user_id);
CREATE TABLE comments (
  id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE, reply_to TEXT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL, created_at INTEGER NOT NULL, hidden_at INTEGER, deleted_at INTEGER
);
CREATE INDEX comments_post ON comments(post_id, created_at);
CREATE INDEX comments_user ON comments(user_id);
CREATE TABLE votes (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_id TEXT NOT NULL, PRIMARY KEY (target_id, user_id)) WITHOUT ROWID;
CREATE TABLE reports (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, target_id TEXT NOT NULL,
  reason TEXT NOT NULL, created_at INTEGER NOT NULL, resolved_at INTEGER, UNIQUE (user_id, target_id)
);
CREATE INDEX reports_open ON reports(resolved_at, target_id);
CREATE TABLE thread_seen (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, seen_at INTEGER NOT NULL, PRIMARY KEY (user_id, post_id)) WITHOUT ROWID;
CREATE TABLE track_steps (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, step_id TEXT NOT NULL, done_at INTEGER NOT NULL, PRIMARY KEY (user_id, step_id)) WITHOUT ROWID;
`,
]

export function migrate(db: Db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)')
  const current = db.get<{ v: number }>('SELECT MAX(v) AS v FROM schema_version')?.v ?? 0
  MIGRATIONS.slice(current).forEach((sql, i) =>
    db.tx(() => {
      db.exec(sql)
      db.run('INSERT INTO schema_version VALUES (?)', current + i + 1)
    }),
  )
}
