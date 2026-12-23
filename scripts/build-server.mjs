import { build } from 'esbuild'
await build({
  entryPoints: { main: 'server/main.ts', 'create-admin': 'server/cli/create-admin.ts', 'seed-demo': 'server/cli/seed-demo.ts', backup: 'server/cli/backup.ts' },
  outdir: 'dist/server', bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: true, logLevel: 'warning',
  banner: { js: "import{createRequire as __r}from'node:module';const require=__r(import.meta.url);" },
})
