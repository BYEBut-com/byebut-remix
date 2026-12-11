#!/usr/bin/env node
/**
 * verify-cache — cache por hash de inputs para verificaciones pesadas.
 *
 * La idea del "organismo que no re-trabaja": un `tsc --noEmit` o un
 * audit:wiring que ya pasó con EXACTAMENTE los mismos inputs no
 * necesita re-correr — el resultado es determinista. Si nada cambió,
 * el check se salta en ~ms en vez de minutos.
 *
 * Cómo funciona:
 * - Hash = sha256 de (path + size + mtime) de cada archivo input,
 *   ordenado. Detecta edits, renames y deletes. NO hashea contenido
 *   (mtime+size es suficiente para fuente y 100× más barato).
 * - Solo se cachean EXITOS (exit 0). Un check que falló se re-corre
 *   siempre — nunca enmascara una rotura.
 * - El cache vive en `.agents/data/verify-cache.json` (local, no se
 *   commitea — CI con checkout limpio siempre corre todo).
 *
 * Uso:
 *   node scripts/verify-cache.mjs wiring      # audit:wiring cacheado
 *   node scripts/verify-cache.mjs tsc         # type-check cacheado
 *   node scripts/verify-cache.mjs all         # wiring + tsc
 *   node scripts/verify-cache.mjs wiring --force
 *
 * Agregar un check nuevo: entrada en CHECKS con `inputs` (dirs/archivos
 * a hashear) y `cmd` (comando a spawnear).
 */

import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const CACHE_PATH = join(ROOT, '.agents', 'data', 'verify-cache.json');

// Directorios que NUNCA aportan señal al hash (ruido + costo de walk).
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.next', 'dist', 'build', 'target', 'coverage',
  '.turbo', '.vercel', 'out', '.cache', 'tmp', 'temp', '_attic',
]);

const SOURCE_EXT = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.rs', '.sql', '.prisma',
]);

/** Checks conocidos. `inputs` = roots a caminar; `cmd` = argv del check. */
const CHECKS = {
  wiring: {
    desc: 'audit:wiring — wiring Express↔Rust↔Next',
    // Inputs = todo lo que audit-wiring.mjs lee: server/, landing-next/src,
    // scripts/, los 7 sidecars Rust (rutas), y las fuentes de "env vars
    // definidas" (.env.example + docker-compose). Si el audit empieza a
    // leer otro árbol, hay que agregarlo acá o el SKIP puede ser stale.
    inputs: [
      'server', 'landing-next/src', 'scripts',
      'rust-sidecar/src', 'rust-sidecar-core/src',
      'rust-autonomous-sidecar/src', 'rust-media-sidecar/src',
      'rust-prediction-sidecar/src', 'rust-game-dev-sidecar/src',
      'rust-dev-core-gateway/src',
      '.env.example', 'landing-next/.env.example', 'server/.env.example',
      'docker-compose.yml', 'docker-compose.yaml', 'package.json',
    ],
    cmd: ['node', 'scripts/wiring-audit/audit-wiring.mjs'],
  },
  tsc: {
    desc: 'tsc --noEmit -p tsconfig.core.json',
    //_inputs = EXACTAMENTE los include de tsconfig.core.json + configs.
    // Si agregás un dir al include del tsconfig, agregalo acá.
    inputs: [
      'server', 'api', 'sdk', 'tests',
      'tsconfig.core.json', 'tsconfig.json', 'package.json',
    ],
    cmd: ['npx', 'tsc', '--noEmit', '-p', 'tsconfig.core.json'],
  },
};

// ─── Hash de inputs ────────────────────────────────────────────────────

function* walk(dir) {
  let entries;
  try {
    entries = readdirSafe(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      yield* walk(p);
    } else if (SOURCE_EXT.has(extname(name))) {
      yield p;
    }
  }
}

function readdirSafe(dir) {
  return readdirSync(dir);
}

function collectFiles(inputs) {
  const files = new Set();
  for (const input of inputs) {
    const abs = resolve(ROOT, input);
    if (!existsSync(abs)) continue;
    if (statSync(abs).isDirectory()) {
      for (const f of walk(abs)) files.add(f);
    } else {
      files.add(abs);
    }
  }
  return [...files].sort();
}

function hashInputs(files) {
  const h = createHash('sha256');
  for (const f of files) {
    let st;
    try {
      st = statSync(f);
    } catch {
      continue; // borrado entre walk y stat — no aporta
    }
    h.update(relative(ROOT, f));
    h.update('\0');
    h.update(String(st.size));
    h.update('\0');
    h.update(String(st.mtimeMs));
    h.update('\0');
  }
  return h.digest('hex');
}

// ─── Cache ─────────────────────────────────────────────────────────────

function loadCache() {
  try {
    return JSON.parse(readFileSync(CACHE_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveCache(cache) {
  mkdirSync(join(ROOT, '.agents', 'data'), { recursive: true });
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
}

// ─── Runner ────────────────────────────────────────────────────────────

function runCmd(cmd) {
  return new Promise((resolvePromise) => {
    const [bin, ...args] = cmd;
    const child = spawn(bin, args, {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32', // npx/.cmd en Windows
      env: process.env,
      windowsHide: true,
    });
    child.on('error', (e) => {
      console.error(`[verify-cache] spawn failed: ${e.message}`);
      resolvePromise(127);
    });
    child.on('exit', (code) => resolvePromise(code ?? 1));
  });
}

async function runCheck(name, { force = false } = {}) {
  const check = CHECKS[name];
  if (!check) {
    console.error(`[verify-cache] check desconocido: ${name} (válidos: ${Object.keys(CHECKS).join(', ')})`);
    return 2;
  }

  const t0 = Date.now();
  const files = collectFiles(check.inputs);
  const hash = hashInputs(files);
  const cache = loadCache();
  const prev = cache[name];

  if (!force && prev?.hash === hash && prev?.ok === true) {
    const ageMin = Math.round((Date.now() - (prev.ts || 0)) / 60000);
    console.log(
      `[verify-cache] ${name}: SKIP — inputs sin cambios ` +
        `(${files.length} archivos, hash ${hash.slice(0, 12)}…, ` +
        `último PASS hace ${ageMin}min). --force para re-correr.`
    );
    return 0;
  }

  console.log(`[verify-cache] ${name}: RUN — ${check.desc} (${files.length} inputs)`);
  const code = await runCmd(check.cmd);
  const ok = code === 0;

  // Solo PASS se cachea; FAIL siempre re-corre (nunca enmascara).
  cache[name] = { hash, ok, ts: Date.now(), code };
  saveCache(cache);

  console.log(
    `[verify-cache] ${name}: ${ok ? 'PASS' : 'FAIL'} en ${Date.now() - t0}ms` +
      (ok ? ' (cacheado)' : ' (NO cacheado — re-corre la próxima vez)')
  );
  return code;
}

// ─── CLI ───────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const force = args.includes('--force');
const names = args.filter((a) => !a.startsWith('--'));
const targets =
  names.length === 0 || names.includes('all')
    ? names.includes('all')
      ? Object.keys(CHECKS)
      : ['wiring', 'tsc']
    : names;

let worst = 0;
for (const name of targets) {
  const code = await runCheck(name, { force });
  if (code !== 0) worst = code;
}
process.exit(worst);
