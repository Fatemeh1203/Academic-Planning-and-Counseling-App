import { createInterface } from 'node:readline/promises'
import { openDatabase } from '../db/node.ts'
import { loadEnv } from '../env.ts'
import { hashPassword } from '../lib/crypto.ts'
import { mobile, password } from '../lib/http.ts'

const env = loadEnv(process.env)
const rl = createInterface({ input: process.stdin, output: process.stdout })
const m = mobile.safeParse(await rl.question('موبایل مدیر: '))
const name = (await rl.question('نام: ')).trim()
const p = password.safeParse(await rl.question('گذرواژه (دست‌کم ۸ نویسه): '))
rl.close()
if (!m.success || !p.success || !name) { console.error('ورودی درست نیست:', m.error?.issues[0]?.message ?? p.error?.issues[0]?.message ?? 'نام خالی است'); process.exit(1) }
const db = openDatabase(env.DATABASE_PATH)
if (db.get('SELECT 1 AS x FROM users WHERE mobile=?', m.data)) { console.error('این شماره از قبل حساب دارد.'); process.exit(1) }
db.run("INSERT INTO users (id,mobile,name,password_hash,role,onboarded_at,created_at) VALUES (?,?,?,?,'admin',?,?)", crypto.randomUUID(), m.data, name, await hashPassword(p.data), Date.now(), Date.now())
console.log('مدیر ساخته شد.')
