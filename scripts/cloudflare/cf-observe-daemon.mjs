#!/usr/bin/env node
/**
 * cf-observe-daemon.mjs — colector periódico de observabilidad Cloudflare.
 *
 * Cada INTERVAL_MIN minutos:
 *   1. Corre scripts/cloudflare/cf-metrics.mjs (GraphQL analytics -> .agents/data/cloudflare/metrics.jsonl)
 *   2. Golpea https://byebut.com/cf-edge/selfcheck y guarda el resultado
 *      (colo, país, TLS) en .agents/data/cloudflare/edge-selfcheck.jsonl
 *
 * Uso:
 *   node scripts/cloudflare/cf-observe-daemon.mjs [--interval 15]
 *   npm run cf:observe
 *
 * Pensado para pm2/systemd/Task Scheduler. Ctrl+C para frenar.
 * El Worker cron byebut-observability hace lo mismo a nivel edge pero queda
 * bloqueado hasta que el API token no tenga IP filtering (ver docs/CLOUDFLARE.md).
 */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = join(ROOT, '.agents', 'data', 'cloudflare');
const EDGE_FILE = join(DATA_DIR, 'edge-selfcheck.jsonl');

const intervalMin = (() => {
  const i = process.argv.indexOf('--interval');
  return i > -1 ? parseInt(process.argv[i + 1], 10) : 15;
})();

function runMetrics() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, 'scripts/cloudflare/cf-metrics.mjs'), '--days', '2'], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    child.on('close', (code) => resolve(code));
  });
}

async function edgeSelfCheck() {
  try {
    const r = await fetch('https://byebut.com/cf-edge/selfcheck', {
      headers: { 'user-agent': 'byebut-cf-observe/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json();
    mkdirSync(DATA_DIR, { recursive: true });
    appendFileSync(EDGE_FILE, JSON.stringify({ probe: 'selfcheck', http: r.status, ...data }) + '\n');
    console.log(`[cf-observe] edge selfcheck OK — colo=${data.colo} country=${data.country}`);
  } catch (e) {
    console.warn(`[cf-observe] edge selfcheck falló: ${e.message}`);
  }
}

async function tick() {
  console.log(`[cf-observe] tick ${new Date().toISOString()}`);
  await runMetrics();
  await edgeSelfCheck();
}

console.log(`[cf-observe] daemon iniciado — intervalo ${intervalMin}min`);
tick();
setInterval(tick, intervalMin * 60_000);
