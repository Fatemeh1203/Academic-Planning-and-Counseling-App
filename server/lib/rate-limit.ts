import { AppError } from './errors.ts'

/** شمارندهٔ پنجره‌ای در حافظه. برای یک پروسه کافی است؛ با چند نمونه باید به Redis منتقل شود. */
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>()

  take(key: string, max: number, windowMs: number, now = Date.now()) {
    let h = this.hits.get(key)
    if (!h || h.reset <= now) this.hits.set(key, (h = { n: 0, reset: now + windowMs }))
    if (++h.n > max) throw new AppError(429, 'rate_limited', 'تعداد درخواست‌ها زیاد بود. کمی صبر کنید و دوباره امتحان کنید.')
    if (this.hits.size > 50_000) this.sweep(now)
  }
  clear(key: string) { this.hits.delete(key) }
  sweep(now = Date.now()) { for (const [k, h] of this.hits) if (h.reset <= now) this.hits.delete(k) }
}
