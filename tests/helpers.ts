import { createApp } from '../server/app.ts'
import type { Deps } from '../server/context.ts'
import { openDatabase } from '../server/db/node.ts'
import { RateLimiter } from '../server/lib/rate-limit.ts'
import { mockGateway } from '../server/services/payments.ts'
import { toJ, todayInTehran } from '../shared/dates.ts'

export const ORIGIN = 'https://app.test'
export const PASS = 'yek-ramz-khoob-7'

export function setup(over: Partial<Deps> = {}) {
  const sent: { mobile: string; code: string }[] = []
  const send = async (mobile: string, code: string) => { sent.push({ mobile, code }) }
  let ip = '1.1.1.1'
  const deps: Deps = {
    db: openDatabase(':memory:'), limiter: new RateLimiter(), gateway: mockGateway(),
    sms: { kind: 'test', otp: send, guardianConsent: send },
    config: { production: true, origin: ORIGIN, dataKey: 'ab'.repeat(32) }, getIp: () => ip, ...over,
  }
  const app = createApp(deps)
  const client = () => {
    let cookie = ''
    const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const r = await app.request(`/api${path}`, { method, headers: { cookie, origin: ORIGIN, ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) })
      const set = r.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]!
      return { status: r.status, body: (await r.json()) as any, headers: r.headers }
    }
    return { call, get: (p: string) => call('GET', p), post: (p: string, b?: unknown) => call('POST', p, b), cookie: () => cookie }
  }
  const lastCode = (m: string) => sent.findLast((s) => s.mobile === m)!.code
  let seq = 0
  const student = async (age = 20) => {
    const c = client(), mobile = `0912${String(++seq).padStart(7, '0')}`
    ip = `10.0.0.${seq}`
    await c.post('/auth/otp', { mobile, purpose: 'signup' })
    const r = await c.post('/auth/signup', { mobile, code: lastCode(mobile), password: PASS, name: 'آزمایش', birthYear: toJ(todayInTehran()).jy - age - 1, birthMonth: 1, acceptTerms: true })
    if (r.status !== 200) throw new Error(JSON.stringify(r.body))
    return { ...c, mobile, id: r.body.id as string }
  }
  const staff = async (role: 'counselor' | 'admin') => {
    const c = await student(30)
    deps.db.run('UPDATE users SET role=? WHERE id=?', role, c.id)
    return c
  }
  const buy = async (c: ReturnType<typeof client>, planId: string) => {
    const r = await c.post('/billing/checkout', { planId })
    if (r.status !== 200) return r
    const authority = new URL(r.body.url, ORIGIN).searchParams.get('Authority')
    return c.post('/billing/verify', { authority, status: 'OK' })
  }
  return { app, deps, sent, client, student, staff, buy, lastCode, setIp: (v: string) => { ip = v } }
}
export const subject = (name = 'ریاضی', weight = 3, mastery = 3) => ({ name, color: 'saffron', weight, mastery })
