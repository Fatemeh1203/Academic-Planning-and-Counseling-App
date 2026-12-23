import { chmodSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const src = process.env.DATABASE_PATH ?? './data/app.db', dir = process.env.BACKUP_DIR ?? './data/backups'
mkdirSync(dir, { recursive: true, mode: 0o700 })
const out = `${dir}/app-${new Date().toISOString().replace(/[:.]/g, '-')}.db`
new DatabaseSync(src).prepare('VACUUM INTO ?').run(out)
chmodSync(out, 0o600)
console.log('پشتیبان ساخته شد:', out)
