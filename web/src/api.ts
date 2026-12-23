export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}
type Transport = (path: string, init: RequestInit) => Promise<Response>
let transport: Transport = (path, init) => fetch(path, init)
/** نسخهٔ نمایشی، همین سرور را داخل مرورگر اجرا می‌کند و فقط این تابع را عوض می‌کند. */
/** چیزهایی که به میزبان صفحه بستگی دارد؛ نسخهٔ نمایشی عوضشان می‌کند. */
export const host = { embedded: false, canDownload: true, note: '' }
export const setTransport = (t: Transport) => { transport = t }

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await transport(`/api${path}`, method === 'GET' ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
  } catch { throw new ApiError(0, 'offline', 'اتصال برقرار نشد. اینترنت را بررسی کنید.') }
  const data = (await r.json().catch(() => null)) as any
  if (!r.ok) throw new ApiError(r.status, data?.error?.code ?? 'unknown', data?.error?.message ?? 'مشکلی پیش آمد. دوباره امتحان کنید.')
  return data as T
}
export const get = <T>(p: string) => api<T>('GET', p)
export const post = <T = unknown>(p: string, b?: unknown) => api<T>('POST', p, b)
export const put = (p: string, b?: unknown) => api('PUT', p, b)
export const patch = <T = unknown>(p: string, b?: unknown) => api<T>('PATCH', p, b)
export const del = (p: string) => api('DELETE', p)
