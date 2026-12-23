import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import initSqlJs from 'sql.js/dist/sql-asm.js'
import { createApp } from '../../../server/app.ts'
import { migrate } from '../../../server/db/schema.ts'
import type { Db, SqlValue } from '../../../server/db/types.ts'
import { RateLimiter } from '../../../server/lib/rate-limit.ts'
import { seedDemo } from '../../../server/services/demo-data.ts'
import { mockGateway } from '../../../server/services/payments.ts'
import { host, setTransport } from '../api.ts'
import { App } from '../app.tsx'
import '../styles.css'

/** همان سرور واقعی، با SQLite داخل مرورگر؛ برای دیدن اپ بدون نصب. */
async function openDb(): Promise<Db> {
  const raw = new (await initSqlJs()).Database()
  raw.run('PRAGMA foreign_keys = ON')
  const all = <T,>(sql: string, ...p: SqlValue[]) => {
    const s = raw.prepare(sql), rows: T[] = []
    try { s.bind(p); while (s.step()) rows.push(s.getAsObject() as T) } finally { s.free() }
    return rows
  }
  const db: Db = {
    all,
    get: <T,>(sql: string, ...p: SqlValue[]) => all<T>(sql, ...p)[0],
    run: (sql, ...p) => { raw.run(sql, p); return { changes: raw.getRowsModified() } },
    exec: (sql) => raw.run(sql),
    tx(fn) {
      raw.run('BEGIN')
      try { const r = fn(); raw.run('COMMIT'); return r } catch (e) { raw.run('ROLLBACK'); throw e }
    },
  }
  migrate(db)
  return db
}

const db = await openDb(), dataKey = '0'.repeat(64)
await seedDemo(db, dataKey)
const silent = async () => {}
const server = createApp({
  db, limiter: new RateLimiter(), gateway: mockGateway(), sms: { kind: 'console', otp: silent, guardianConsent: silent },
  config: { production: false, origin: 'http://demo.local', dataKey }, getIp: () => 'demo',
})
setTransport(async (path, init) => server.fetch(new Request(`http://demo.local${path}`, init)))
host.embedded = true
host.canDownload = window.self === window.top
host.note = ' با بستن صفحه همه‌چیز از نو شروع می‌شود.'
createRoot(document.getElementById('root')!).render(<MemoryRouter><App /></MemoryRouter>)
