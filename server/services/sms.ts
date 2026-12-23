export interface SmsSender {
  kind: string
  otp(mobile: string, code: string): Promise<void>
  guardianConsent(mobile: string, code: string): Promise<void>
}

/** فقط برای حالت demo: پیامک را به جای ارسال، در کنسول چاپ می‌کند. */
export const consoleSms: SmsSender = {
  kind: 'console',
  async otp(mobile, code) { console.log(`[sms] ${mobile} کد ورود: ${code}`) },
  async guardianConsent(mobile, code) { console.log(`[sms] ${mobile} کد رضایت والد: ${code}`) },
}

/** سرویس «اعتبارسنجی» کاوه‌نگار. کلید داخل آدرس است، پس آدرس هرگز نباید لاگ شود. */
export function kavenegar(o: { apiKey: string; otpTemplate: string; guardianTemplate: string }, fetcher: typeof fetch = fetch): SmsSender {
  const send = async (mobile: string, code: string, template: string) => {
    let status = 0
    try {
      const q = new URLSearchParams({ receptor: mobile, token: code, template })
      const r = await fetcher(`https://api.kavenegar.com/v1/${encodeURIComponent(o.apiKey)}/verify/lookup.json?${q}`, { signal: AbortSignal.timeout(10_000) })
      status = ((await r.json()) as { return?: { status?: number } }).return?.status ?? r.status
    } catch { /* پیام خطای شبکه می‌تواند آدرس و کلید را در خود داشته باشد */ }
    if (status !== 200) throw new Error(`sms provider failed (${status})`)
  }
  return {
    kind: 'kavenegar',
    otp: (m, c) => send(m, c, o.otpTemplate),
    guardianConsent: (m, c) => send(m, c, o.guardianTemplate),
  }
}
