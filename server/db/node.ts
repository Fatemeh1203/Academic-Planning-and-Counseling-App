import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { migrate } from './schema.ts'
import type { Db } from './types.ts'

export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const raw = new DatabaseSync(path)
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;')
  const db: Db = {
    all: <T>(sql: string, ...p: any[]) => raw.prepare(sql).all(...p) as T[],
    get: <T>(sql: string, ...p: any[]) => raw.prepare(sql).get(...p) as T | undefined,
    run: (sql, ...p) => ({ changes: Number(raw.prepare(sql).run(...p).changes) }),
    exec: (sql) => raw.exec(sql),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE')
      try {
        const r = fn()
        raw.exec('COMMIT')
        return r
      } catch (e) {
        raw.exec('ROLLBACK')
        throw e
      }
    },
  }
  migrate(db)
  return db
}
