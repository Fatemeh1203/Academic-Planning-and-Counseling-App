/** پیام این خطا فارسی و برای کاربر است؛ جزئیات فنی هرگز در آن نگذارید. */
export class AppError extends Error {
  constructor(public status: 400 | 401 | 402 | 403 | 404 | 409 | 429 | 502, public code: string, message: string) { super(message) }
}
export const notFound = () => new AppError(404, 'not_found', 'موردی پیدا نشد.')
export const forbidden = () => new AppError(403, 'forbidden', 'به این بخش دسترسی ندارید.')
export const needsPlan = (message: string) => new AppError(402, 'needs_plan', message)
export const badInput = (message: string) => new AppError(400, 'bad_input', message)
