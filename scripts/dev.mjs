import { spawn } from 'node:child_process'
const run = (s) => spawn('npm', ['run', s], { stdio: 'inherit' })
const kids = [run('dev:server'), run('dev:web')]
process.on('SIGINT', () => kids.forEach((k) => k.kill('SIGINT')))
