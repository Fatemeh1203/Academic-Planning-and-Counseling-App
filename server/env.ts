import { z } from 'zod'

const bool = z.enum(['0', '1']).default('0').transform((v) => v === '1')

const schema = z.object({
  /** demo: پیامک و پرداخت شبیه‌سازی می‌شوند. production: بدون سرویس واقعی اصلاً بالا نمی‌آید. */
  APP_MODE: z.enum(['demo', 'production']).default('production'),
  APP_ORIGIN: z.url().default('http://localhost:3000'),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_PATH: z.string().default('./data/app.db'),
  DATA_KEY: z.string().default(''),
  TRUST_PROXY: bool,
  SMS_PROVIDER: z.enum(['console', 'kavenegar']).default('console'),
  KAVENEGAR_API_KEY: z.string().default(''),
  KAVENEGAR_OTP_TEMPLATE: z.string().default(''),
  KAVENEGAR_GUARDIAN_TEMPLATE: z.string().default(''),
  PAYMENT_GATEWAY: z.enum(['mock', 'zarinpal']).default('mock'),
  ZARINPAL_MERCHANT_ID: z.string().default(''),
  ZARINPAL_SANDBOX: bool,
})

export type Env = z.infer<typeof schema>

export function loadEnv(source: Record<string, string | undefined>): Env {
  const env = schema.parse(source)
  const errors: string[] = []
  if (!/^[0-9a-f]{64}$/i.test(env.DATA_KEY)) errors.push('DATA_KEY باید ۶۴ نویسهٔ هگز باشد (openssl rand -hex 32)')
  if (env.SMS_PROVIDER === 'kavenegar' && !(env.KAVENEGAR_API_KEY && env.KAVENEGAR_OTP_TEMPLATE && env.KAVENEGAR_GUARDIAN_TEMPLATE)) errors.push('تنظیمات کاوه‌نگار کامل نیست')
  if (env.PAYMENT_GATEWAY === 'zarinpal' && !env.ZARINPAL_MERCHANT_ID) errors.push('ZARINPAL_MERCHANT_ID خالی است')
  if (env.APP_MODE === 'production') {
    if (!env.APP_ORIGIN.startsWith('https://')) errors.push('APP_ORIGIN در حالت production باید https باشد')
    if (env.SMS_PROVIDER === 'console') errors.push('در حالت production سرویس پیامک واقعی لازم است')
    if (env.PAYMENT_GATEWAY === 'mock' || env.ZARINPAL_SANDBOX) errors.push('در حالت production درگاه پرداخت واقعی لازم است')
  }
  if (errors.length) throw new Error(`پیکربندی نادرست:\n- ${errors.join('\n- ')}`)
  return env
}
