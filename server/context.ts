import type { Context } from 'hono'
import type { Entitlements, PlanId } from '../shared/plans.ts'
import type { Db } from './db/types.ts'
import type { RateLimiter } from './lib/rate-limit.ts'
import type { PaymentGateway } from './services/payments.ts'
import type { SmsSender } from './services/sms.ts'

export interface Deps {
  db: Db
  sms: SmsSender
  gateway: PaymentGateway
  limiter: RateLimiter
  config: { production: boolean; origin: string; dataKey: string }
  getIp: (c: Context) => string
}

export type Role = 'student' | 'counselor' | 'admin'
export interface UserRow {
  id: string; mobile: string; name: string; password_hash: string; role: Role
  birth_year: number | null; birth_month: number | null; level: string | null; field: string | null
  availability: string; day_start_min: number
  guardian_mobile: string | null; guardian_consent_at: number | null
  counselor_id: string | null; share_progress: number
  nick: string | null; nick_key: string | null; community_ban_at: number | null
  onboarded_at: number | null; disabled_at: number | null; created_at: number
}
export interface AppEnv { Variables: { user: UserRow; sessionHash: string; plan: PlanId; ent: Entitlements } }
export type Ctx = Context<AppEnv>
