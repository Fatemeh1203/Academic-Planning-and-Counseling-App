export type SqlValue = string | number | null
export interface Db {
  all<T>(sql: string, ...params: SqlValue[]): T[]
  get<T>(sql: string, ...params: SqlValue[]): T | undefined
  run(sql: string, ...params: SqlValue[]): { changes: number }
  exec(sql: string): void
  /** تابع باید همگام باشد؛ خطا همهٔ تغییرات را برمی‌گرداند. */
  tx<T>(fn: () => T): T
}
