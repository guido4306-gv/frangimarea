// Avvia insieme l'emulatore locale e Vite (nessun progetto Supabase necessario).
import { spawn } from 'node:child_process';

const env = { ...process.env, VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'local-dev-key' };
const children = [
  spawn(process.execPath, ['scripts/local-server.ts'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', ...process.argv.slice(2)], { stdio: 'inherit', env }),
];
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', stop));
