import type { Db } from '../db/types.ts'
export const audit = (db: Db, actor: string | null, action: string, target: string | null = null, ip: string | null = null) =>
  db.run('INSERT INTO audit_log VALUES (?,?,?,?,?,?)', crypto.randomUUID(), actor, action, target, ip, Date.now())
