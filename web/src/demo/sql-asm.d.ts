declare module 'sql.js/dist/sql-asm.js' {
  interface Statement { bind(p: unknown[]): boolean; step(): boolean; getAsObject(): Record<string, unknown>; free(): void }
  interface Database { prepare(sql: string): Statement; run(sql: string, p?: unknown[]): void; getRowsModified(): number }
  const init: () => Promise<{ Database: new () => Database }>
  export default init
}
