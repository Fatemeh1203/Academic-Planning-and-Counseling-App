export interface PaymentGateway {
  kind: string
  request(p: { amountToman: number; description: string; callbackUrl: string }): Promise<{ authority: string; redirectUrl: string }>
  /** فقط پاسخ همین تابع معیار پرداخت است، نه پارامترهایی که مرورگر برمی‌گرداند. */
  verify(p: { amountToman: number; authority: string }): Promise<{ ok: boolean; refId: string | null }>
}

/** فقط برای حالت demo: کاربر به صفحهٔ پرداخت آزمایشی داخل خود اپ می‌رود. */
export function mockGateway(): PaymentGateway {
  return {
    kind: 'mock',
    async request({ amountToman }) {
      const authority = `MOCK-${crypto.randomUUID()}`
      return { authority, redirectUrl: `/pay/mock?Authority=${authority}&amount=${amountToman}` }
    },
    async verify({ authority }) { return { ok: authority.startsWith('MOCK-'), refId: String(Date.now()).slice(-9) } },
  }
}

export function zarinpal(o: { merchantId: string; sandbox: boolean }, fetcher: typeof fetch = fetch): PaymentGateway {
  const base = o.sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com'
  const post = async (path: string, body: object) => {
    const r = await fetcher(`${base}/pg/v4/payment/${path}.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ merchant_id: o.merchantId, ...body }),
      signal: AbortSignal.timeout(15_000),
    })
    return (await r.json()) as { data?: { code?: number; authority?: string; ref_id?: number } }
  }
  return {
    kind: 'zarinpal',
    async request({ amountToman, description, callbackUrl }) {
      const { data } = await post('request', { amount: amountToman, currency: 'IRT', description, callback_url: callbackUrl })
      if (data?.code !== 100 || !data.authority) throw new Error(`zarinpal request failed (${data?.code})`)
      return { authority: data.authority, redirectUrl: `${base}/pg/StartPay/${data.authority}` }
    },
    async verify({ amountToman, authority }) {
      const { data } = await post('verify', { amount: amountToman, authority })
      // ۱۰۰: تأیید شد، ۱۰۱: پیش‌تر تأیید شده بود (مثلاً پاسخ قبلی به ما نرسیده).
      return { ok: data?.code === 100 || data?.code === 101, refId: data?.ref_id ? String(data.ref_id) : null }
    },
  }
}
