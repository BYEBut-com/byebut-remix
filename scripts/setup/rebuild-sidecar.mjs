#!/usr/bin/env node
/**
 * rebuild-sidecar.mjs — Rebuild coordinado de sidecars Rust en Windows/POSIX.
 *
 * Resuelve dos problemas reales:
 *   1. File lock (.local-runtime/cargo-build.lock) para evitar `cargo build`
 *      concurrentes compitiendo por el directorio `target/`.
 *   2. En Windows, un `.exe` en uso por pm2 bloquea la escritura con
 *      "Acceso denegado": hace `pm2 stop` → `cargo build` → `pm2 restart`
 *      → health-check `/health`.
 *
 * Uso:
 *   node scripts/setup/rebuild-sidecar.mjs <nombre...> [--debug] [--no-restart]
 *   node scripts/setup/rebuild-sidecar.mjs --list
 *
 * Ejemplos:
 *   node scripts/setup/rebuild-sidecar.mjs prediction
 *   node scripts/setup/rebuild-sidecar.mjs autonomous llm --debug
 */

import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const LOCK_PATH = join(RUNTIME_DIR, 'cargo-build.lock');
const IS_WINDOWS = process.platform === 'win32';

function loadSidecarKey() {
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return '';
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^SIDECAR_API_KEY=(.+)$/);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function acquireBuildLock(timeoutMs = 120_000) {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try {
      const fd = openSync(LOCK_PATH, 'wx');
      writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
      closeSync(fd);
      return;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      if (Date.now() > deadline) {
        throw new Error(`Timeout esperando lock de build (${LOCK_PATH}). Si quedó huérfano, borralo manualmente.`);
      }
      console.log('[rebuild] Esperando lock de cargo build...');
      await sleep(2000);
    }
  }
}

function releaseBuildLock() {
  try {
    rmSync(LOCK_PATH, { force: true });
  } catch {
    // ignore
  }
}

function resolveSidecars(queries) {
  const matched = [];
  for (const q of queries) {
    const lower = q.toLowerCase();
    const found = SIDECARS.find(
      (s) =>
        s.name.toLowerCase() === lower ||
        s.dir.toLowerCase() === lower ||
        s.name.toLowerCase().includes(lower) ||
        s.dir.toLowerCase().includes(lower)
    );
    if (!found) {
      console.error(`[rebuild] Sidecar desconocido: "${q}". Usá --list para ver opciones.`);
      process.exit(1);
    }
    if (!matched.some((m) => m.name === found.name)) {
      matched.push(found);
    }
  }
  return matched;
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: IS_WINDOWS,
    ...opts,
  });
  return res.status === 0;
}

function pm2ProcessName(sidecar) {
  const res = spawnSync('pm2', ['jlist'], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (res.error?.code === 'ENOENT') return null;
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`No se pudo consultar PM2 (exit ${res.status})`);
  }

  let processes;
  try {
    processes = JSON.parse(res.stdout);
  } catch {
    throw new Error('PM2 devolvió una lista de procesos inválida');
  }

  const expectedCwd = resolve(ROOT, sidecar.dir).toLowerCase();
  const expectedBin = `${sidecar.bin}${IS_WINDOWS ? '.exe' : ''}`.toLowerCase();
  const process = processes.find((entry) => {
    const env = entry.pm2_env;
    return (
      typeof env?.pm_exec_path === 'string' &&
      typeof env?.pm_cwd === 'string' &&
      env.pm_exec_path.split(/[\\/]/).at(-1).toLowerCase() === expectedBin &&
      resolve(env.pm_cwd).toLowerCase() === expectedCwd
    );
  });
  return process?.name ?? null;
}

function checkHealth(url, apiKey) {
  return new Promise((resolveHealth) => {
    const u = new URL(url);
    const req = request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method: 'GET',
        timeout: 2000,
        headers: apiKey ? { 'x-sidecar-key': apiKey } : {},
      },
      (res) => {
        res.resume();
        resolveHealth(res.statusCode >= 200 && res.statusCode < 300);
      }
    );
    req.on('error', () => resolveHealth(false));
    req.on('timeout', () => {
      req.destroy();
      resolveHealth(false);
    });
    req.end();
  });
}

async function waitForHealth(sidecar, apiKey, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkHealth(sidecar.health, apiKey)) return true;
    await sleep(1000);
  }
  return false;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Uso: node scripts/setup/rebuild-sidecar.mjs <nombre...> [--debug] [--no-restart] [--list]');
    process.exit(0);
  }
  if (args.includes('--list')) {
    for (const s of SIDECARS) {
      console.log(`  ${s.name.padEnd(28)} dir=${s.dir.padEnd(26)} port=${s.port}`);
    }
    process.exit(0);
  }

  const release = !args.includes('--debug');
  const restart = !args.includes('--no-restart');
  const names = args.filter((a) => !a.startsWith('--'));
  const targets = resolveSidecars(names);
  const apiKey = loadSidecarKey();

  await acquireBuildLock();
  process.on('SIGINT', () => {
    releaseBuildLock();
    process.exit(130);
  });

  try {
    for (const s of targets) {
      const pm2Name = pm2ProcessName(s);
      const inPm2 = Boolean(pm2Name);
      if (inPm2) {
        console.log(`[rebuild] pm2 stop ${pm2Name}...`);
        if (!run('pm2', ['stop', pm2Name])) {
          throw new Error(`No se pudo detener ${pm2Name} antes del build`);
        }
      }

      const cargoArgs = ['build'];
      if (release) cargoArgs.push('--release');
      if (s.dir === 'rust-sidecar') {
        cargoArgs.push('--manifest-path', 'rust-sidecar/Cargo.toml', '--bin', s.bin);
      } else {
        cargoArgs.push('-p', s.dir);
      }

      console.log(`[rebuild] cargo ${cargoArgs.join(' ')}...`);
      const ok = run('cargo', cargoArgs);
      if (!ok) {
        console.error(`[rebuild] Falló cargo build para ${s.name}`);
        if (inPm2 && restart) {
          console.log(`[rebuild] Re-levantando ${pm2Name} con binario anterior...`);
          run('pm2', ['restart', pm2Name]);
        }
        process.exit(1);
      }

      if (inPm2 && restart) {
        console.log(`[rebuild] pm2 restart ${pm2Name}...`);
        if (!run('pm2', ['restart', pm2Name])) {
          throw new Error(`No se pudo reiniciar ${pm2Name} después del build`);
        }
        const healthy = await waitForHealth(s, apiKey);
        console.log(`[rebuild] ${s.name} health: ${healthy ? 'OK' : 'TIMEOUT (revisar pm2 logs)'}`);
        if (!healthy) process.exitCode = 1;
      }
    }
  } finally {
    releaseBuildLock();
  }
}

main().catch((err) => {
  console.error('[rebuild] Error:', err.message);
  releaseBuildLock();
  process.exit(1);
});
