import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const demo = (f: string) => fileURLToPath(new URL(`./web/src/demo/${f}`, import.meta.url))
/** دو فایل وابسته به Node را فقط در پیش‌نمایش مرورگری عوض می‌کند. */
const browserServer: Plugin = {
  name: 'browser-server',
  enforce: 'pre',
  resolveId: (id) => (/(^|\/)crypto\.ts$/.test(id) ? demo('crypto.ts') : /\/session-cookie\.ts$/.test(id) ? demo('session-cookie.ts') : null),
}

export default defineConfig({
  root: 'web',
  publicDir: false,
  plugins: [browserServer, react(), viteSingleFile()],
  build: { outDir: '../dist-demo', emptyOutDir: true, target: 'es2022', rollupOptions: { input: 'web/demo.html' } },
})
