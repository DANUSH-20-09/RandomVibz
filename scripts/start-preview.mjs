import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { startLocalInfra } from './local-preview-infra.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) {
      out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return out;
}

const PG_PORT = Number(process.env.LOCAL_PG_PORT || 5432);
const REDIS_PORT = Number(process.env.LOCAL_REDIS_PORT || 6379);
const BACKEND_PORT = Number(process.env.PORT || 3000);
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 5174);

const dataDir = path.join(ROOT_DIR, '.local-pgdata');
fs.mkdirSync(dataDir, { recursive: true });

const infra = await startLocalInfra({ pgPort: PG_PORT, redisPort: REDIS_PORT, dataDir });
const dotEnv = loadEnvFile(path.join(ROOT_DIR, 'backend/.env'));

const backendEnv = {
  ...process.env,
  ...dotEnv,
  NODE_ENV: 'development',
  PORT: String(BACKEND_PORT),
  HOST: '127.0.0.1',
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/postgres?sslmode=disable&pgbouncer=true&connection_limit=1`,
  DIRECT_URL: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/postgres?sslmode=disable`,
  REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
  FRONTEND_URL: `http://localhost:${FRONTEND_PORT}`,
  JWT_SECRET:
    dotEnv.JWT_SECRET && dotEnv.JWT_SECRET.length >= 32
      ? dotEnv.JWT_SECRET
      : 'randomvibz-local-preview-jwt-secret-key-min-32',
};

const backendProc = spawn('node', ['backend/dist/index.js'], {
  cwd: ROOT_DIR,
  env: backendEnv,
  stdio: 'inherit',
});

// Wait for backend health before launching Vite so initial browser loads hit a live API
for (let i = 0; i < 40; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${BACKEND_PORT}/api/health`);
    if (res.ok) break;
  } catch {
    // Wait for Fastify
  }
  await new Promise((r) => setTimeout(r, 150));
}

const frontendProc = spawn(
  'npm',
  ['run', 'dev', '--workspace=frontend', '--', '--port', String(FRONTEND_PORT), '--strictPort'],
  {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  }
);

console.log(`RandomVibz Preview Ready: http://localhost:${FRONTEND_PORT}`);

const shutdown = async () => {
  frontendProc.kill('SIGTERM');
  backendProc.kill('SIGTERM');
  await infra.stop();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
