import { openDatabase } from '../db/node.ts'
import { loadEnv } from '../env.ts'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedDemo } from '../services/demo-data.ts'

const env = loadEnv(process.env)
if (env.APP_MODE === 'production') { console.error('دادهٔ نمونه در حالت production ساخته نمی‌شود.'); process.exit(1) }
try {
  await seedDemo(openDatabase(env.DATABASE_PATH), env.DATA_KEY)
  console.log('دادهٔ نمونه ساخته شد. گذرواژهٔ همه:', DEMO_PASSWORD)
  console.table(DEMO_ACCOUNTS)
} catch (e) { console.error((e as Error).message); process.exit(1) }
