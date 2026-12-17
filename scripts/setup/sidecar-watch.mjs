#!/usr/bin/env node
/**
 * sidecar-watch.mjs — Trigger automático de rebuilds de sidecars Rust.
 *
 * Vigila `src/` de cada sidecar (fs.watch recursive) y, con debounce por
 * sidecar, dispara `rebuild-sidecar.mjs <name>` — que ya serializa todo
 * (lock local + lease Nervio + blue-green). El watcher NO buildea: solo
 * encola rebuilds, uno por sidecar a la vez.
 *
 * Reglas:
 *   - Debounce (default 20s): una tanda de saves = UN rebuild.
 *   - Si llega otro cambio mientras el rebuild corre → marca "dirty" y
 *     re-corre UNA vez al terminar (nunca dos rebuilds simultáneos del
 *     mismo sidecar; el lifecycle lock del script es la segunda línea).
 *   - Kill-switch: BYEBUT_SIDECAR_WATCH=off (o arg --once para un solo
 *     ciclo de vida de prueba).
 *   - Log por sidecar en .local-runtime/watch-<name>.log
 *
 * Uso:
 *   node scripts/setup/sidecar-watch.mjs            # watcher residente
 *   pm2 start scripts/setup/sidecar-watch.mjs --name byebut-sidecar-watch --cwd <root>
 */

import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, statSync, watch } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const REBUILD_SCRIPT = join(ROOT, 'scripts', 'setup', 'rebuild-sidecar.mjs');
const DEBOUNCE_MS = Number(process.env.BYEBUT_WATCH_DEBOUNCE_MS || 20_000);
// 2026-12-17: 90s era insuficiente — el swarm escribe src/ de forma casi
// continua (misiones de auto-mejora) y cada rebuild = restart del slot
// activo = goals en vuelo muertos (INTERRUPTED_BY_RESTART). 10min de
// intervalo mínimo serializa los deploys a ~144/día por sidecar worst-case
// sin perder el auto-deploy.
const MIN_INTERVAL_MS = Number(process.env.BYEBUT_WATCH_MIN_INTERVAL_MS || 600_000);
// fs.watch recursive en Windows dispara eventos fantasma (archivos que no
// cambiaron, filenames null, renombres de directorios). Solo un archivo de
// código con mtime realmente reciente cuenta como cambio.
const SRC_FILE = /\.(rs|toml)$/i;
const FRESH_MS = 15_000;
const DISABLED = /^(off|0|false|no)$/i.test(process.env.BYEBUT_SIDECAR_WATCH ?? '');

mkdirSync(RUNTIME_DIR, { recursive: true });

// sidecar name → { srcDir, timer, running, dirty, pendingChanges }
const watched = new Map();

for (const s of SIDECARS) {
  const srcDir = join(ROOT, s.dir, 'src');
  if (!existsSync(srcDir)) continue;
  watched.set(s.name, { name: s.name, srcDir, timer: null, running: false, dirty: false });
}

function log(name, msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  process.stdout.write(`[watch:${name}] ${msg}\n`);
  try {
    appendFileSync(join(RUNTIME_DIR, `watch-${name}.log`), line);
  } catch {
    /* best-effort */
  }
}

function isRealSourceChange(state, filename) {
  if (!filename || !SRC_FILE.test(filename)) return false;
  try {
    const st = statSync(join(state.srcDir, filename));
    if (!st.isFile()) return false;
    return Date.now() - st.mtimeMs < FRESH_MS;
  } catch {
    return false; // archivo borrado o path raro → no es un save
  }
}

function runRebuild(name) {
  const state = watched.get(name);
  if (!state) return;
  // Anti-storm: dos rebuilds del mismo sidecar nunca arrancan a menos de
  // MIN_INTERVAL_MS (los builds duran minutos igual; esto solo frena ráfagas).
  if (state.lastSpawn && Date.now() - state.lastSpawn < MIN_INTERVAL_MS) {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => runRebuild(name), MIN_INTERVAL_MS);
    return;
  }
  if (state.running) {
    state.dirty = true;
    return;
  }
  state.lastSpawn = Date.now();
  state.running = true;
  state.dirty = false;
  log(name, `src/ cambió — disparando rebuild-sidecar.mjs ${name}`);
  const out = openSync(join(RUNTIME_DIR, `rebuild-${name}-auto.log`), 'a');
  const err = openSync(join(RUNTIME_DIR, `rebuild-${name}-auto.err.log`), 'a');
  const child = spawn(process.execPath, [REBUILD_SCRIPT, name], {
    cwd: ROOT,
    stdio: ['ignore', out, err],
    env: process.env,
    windowsHide: true,
  });
  child.on('exit', (code) => {
    state.running = false;
    log(name, `rebuild terminó (exit ${code})${state.dirty ? ' — hubo cambios durante el build, re-programo' : ''}`);
    if (state.dirty) {
      state.dirty = false;
      state.timer = setTimeout(() => runRebuild(name), DEBOUNCE_MS);
    }
  });
  child.on('error', (e) => {
    state.running = false;
    log(name, `ERROR spawneando rebuild: ${e.message}`);
  });
}

function onChange(name, filename) {
  const state = watched.get(name);
  if (!state) return;
  // Solo cambios reales de archivos fuente (ver isRealSourceChange).
  if (!isRealSourceChange(state, filename)) return;
  if (state.timer) clearTimeout(state.timer);
  state.timer = setTimeout(() => {
    state.timer = null;
    runRebuild(name);
  }, DEBOUNCE_MS);
}

if (DISABLED) {
  console.log('[watch] BYEBUT_SIDECAR_WATCH=off — watcher desactivado');
  process.exit(0);
}

let watchers = 0;
for (const state of watched.values()) {
  try {
    const w = watch(state.srcDir, { recursive: true }, (_ev, filename) => onChange(state.name, filename));
    w.on('error', (e) => log(state.name, `watch error en ${state.srcDir}: ${e.message}`));
    watchers++;
  } catch (e) {
    log(state.name, `no se pudo vigilar ${state.srcDir}: ${e.message}`);
  }
}

console.log(`[watch] vigilando src/ de ${watchers} sidecars — debounce ${DEBOUNCE_MS / 1000}s — Ctrl+C para salir`);
for (const name of watched.keys()) console.log(`  - ${name}`);

process.on('SIGINT', () => {
  console.log('\n[watch] shutdown');
  for (const state of watched.values()) {
    if (state.timer) clearTimeout(state.timer);
  }
  process.exit(0);
});
