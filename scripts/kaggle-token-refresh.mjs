#!/usr/bin/env node
// kaggle-token-refresh — el MODEL_PROXY_API_KEY (Kaggle Model Proxy,
// claude-sonnet/gpt-5 gratis) expira ~2h. Corre `kaggle benchmarks auth`
// y, solo si la key cambió, reinicia byebut-llm-sidecar para que tome el
// nuevo env (config_for lee std::env del proceso, no el .env en caliente).
// Registrado como cron pm2 cada 90min en ecosystem.config.cjs.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV = path.join(ROOT, '.env');

const readKey = () => {
  const m = fs.readFileSync(ENV, 'utf8').match(/^MODEL_PROXY_API_KEY=(.+)$/m);
  return m ? m[1].trim() : null;
};

const before = readKey();
console.log(`[kaggle-refresh] key actual: ${before ? before.slice(0, 12) + '…' : 'AUSENTE'}`);

// En Windows `pm2` es pm2.cmd: execFileSync no resuelve .cmd sin shell
// (spawnSync pm2 ENOENT). Con shell:true en win32 resuelve vía PATH.
const PM2_BIN = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
const PM2_OPTS = {
  cwd: ROOT,
  stdio: 'inherit',
  timeout: 60_000,
  windowsHide: true,
  shell: process.platform === 'win32',
};

try {
  execFileSync('kaggle', ['benchmarks', 'auth', '-y', '--env-file', ENV], {
    cwd: ROOT,
    stdio: 'inherit',
    timeout: 240_000,
    windowsHide: true,
  });
} catch (e) {
  console.error('[kaggle-refresh] kaggle benchmarks auth falló:', e.message);
  process.exit(1);
}

const after = readKey();
if (after && after !== before) {
  console.log('[kaggle-refresh] token renovado → reiniciando byebut-llm-sidecar');
  try {
    execFileSync(PM2_BIN, ['restart', 'byebut-llm-sidecar', '--update-env'], PM2_OPTS);
  } catch (e) {
    console.error('[kaggle-refresh] pm2 restart falló:', e.message);
    process.exit(1);
  }
} else {
  console.log('[kaggle-refresh] token sin cambios, no hace falta restart');
}
