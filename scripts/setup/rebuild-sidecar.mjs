#!/usr/bin/env node
/**
 * rebuild-sidecar.mjs — Rebuild coordinado de sidecars Rust en Windows/POSIX.
 *
 * Resuelve cuatro problemas reales:
 *   1. File lock (.local-runtime/cargo-build.lock) para evitar `cargo build`
 *      concurrentes compitiendo por el directorio `target/`.
 *   2. Lock de ciclo de vida por sidecar (.local-runtime/rebuild-<name>.lock)
 *      que serializa stop→build→restart→health entre procesos/agentes.
 *   3. Lease de servicio en Nervio (`svc:<name>` vía write_intent en :8080):
 *      serializa rebuilds del mismo servicio ENTRE máquinas/procesos, con
 *      TTL y release por evento `implement`. `BYEBUT_REBUILD_LEASE=off` lo
 *      desactiva; fail-open si Nervio está caído.
 *   4. Blue-green (default en pm2+restart): `cargo build` con el servicio
 *      UP, el binario nuevo se levanta como candidato en puerto alterno
 *      (health-gate), y solo si pasa healthy se hace el swap pm2
 *      (stop → copy exe → restart, gap ≈ startup). Si el candidato no
 *      levanta, el deploy se aborta con el estable intacto; si el swap
 *      falla, rollback automático del exe anterior. `--no-bluegreen`
 *      fuerza el flujo clásico stop→build→restart.
 *
 * Uso:
 *   node scripts/setup/rebuild-sidecar.mjs <nombre...> [--debug] [--no-restart] [--no-bluegreen] [--no-bg-live] [--list]
 *   node scripts/setup/rebuild-sidecar.mjs --list
 *   node scripts/setup/rebuild-sidecar.mjs autonomous --force-rebuild-lock  # rompe lock de otro proceso vivo
 *
 * Ejemplos:
 *   node scripts/setup/rebuild-sidecar.mjs prediction
 *   node scripts/setup/rebuild-sidecar.mjs autonomous llm --debug
 */

import { spawn, spawnSync } from 'node:child_process';
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { connect } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';
import { sidecarSignatureHeaders } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const LOCK_PATH = join(RUNTIME_DIR, 'cargo-build.lock');
const IS_WINDOWS = process.platform === 'win32';

// Lock de ciclo de vida por sidecar: cubre stop → build → restart → health.
// El cargo-build.lock solo serializa el `cargo build` (target/ compartido);
// sin este, dos rebuilds del MISMO sidecar se pisan el puerto pm2
// (AddrInUse loop — incidente 2026-12-09).
function lifecycleLockPath(sidecarName) {
  return join(RUNTIME_DIR, `rebuild-${sidecarName}.lock`);
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM'; // existe pero sin permiso → vivo
  }
}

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

/** TCP connect a 127.0.0.1:port — true si algo acepta (servicio vivo). */
function portAccepting(port, host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise((resolvePort) => {
    const sock = connect({ host, port, timeout: timeoutMs });
    sock.once('connect', () => {
      sock.destroy();
      resolvePort(true);
    });
    sock.once('timeout', () => {
      sock.destroy();
      resolvePort(false);
    });
    sock.once('error', () => resolvePort(false));
  });
}

/** Espera a que el puerto quede libre tras `pm2 stop` — en Windows el
 *  proceso tarda en morir del todo y el exe sigue lockeado (EBUSY) aunque
 *  pm2 ya reporta 'stopped'. Incidente 2026-12-13: copyfile al slot green
 *  falló con EBUSY después del flip de tráfico → slot caído sin standby. */
async function waitForPortFree(port, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await portAccepting(port))) return true;
    await sleep(500);
  }
  return !(await portAccepting(port));
}

/** copyFileSync con retry para locks transitorios de Windows (EBUSY/EPERM/
 *  EACCES mientras el proceso viejo termina de liberar el exe). */
async function copyWithRetry(src, dest, { attempts = 10, delayMs = 1000, label = '' } = {}) {
  for (let i = 1; ; i++) {
    try {
      copyFileSync(src, dest);
      return;
    } catch (e) {
      const transient = /EBUSY|EPERM|EACCES/i.test(e.code ?? '') || /being used|denied|lock/i.test(e.message ?? '');
      if (!transient || i >= attempts) {
        if (transient) {
          throw new Error(`copy ${label || src} → ${dest} sigue lockeado tras ${attempts} intentos (${e.code ?? e.message})`);
        }
        throw e;
      }
      console.log(`[rebuild] copy lockeado (${e.code ?? e.message}) — reintento ${i}/${attempts} en ${delayMs}ms...`);
      await sleep(delayMs);
    }
  }
}

/** Instala src sobre dest. Si dest está lockeado de forma PERMANENTE —
 *  otro proceso corre el mismo exe (ej. byebut-sidecar-l1 comparte
 *  byebut-sidecar.exe con byebut-sidecar) — Windows permite RENOMBRAR un
 *  ejecutable en ejecución: se mueve a dest.replaced-<ts> y el nuevo queda
 *  en el path. El proceso viejo sigue corriendo la imagen renombrada
 *  hasta que lo reinicien (hay que reiniciar TAMBIÉN ese proceso para que
 *  tome el binario nuevo). */
async function installExe(src, dest, { label = '' } = {}) {
  try {
    await copyWithRetry(src, dest, { label });
    return 'copied';
  } catch (e) {
    if (!existsSync(dest)) throw e;
    const aside = `${dest}.replaced-${Date.now().toString(36)}${IS_WINDOWS ? '.exe' : ''}`;
    renameSync(dest, aside);
    try {
      copyFileSync(src, dest);
    } catch (e2) {
      try {
        renameSync(aside, dest);
      } catch {
        /* ignore */
      }
      throw e2;
    }
    console.log(
      `[rebuild] ${label || dest}: exe bloqueado por otro proceso — rename-aside a ${aside.split(/[\\/]/).pop()} ` +
        `(el proceso viejo sigue con el binario anterior hasta su restart)`
    );
    return 'rename-aside';
  }
}

// Default 25min: varios sidecars pueden encolar rebuilds (watcher dispara en
// paralelo) y un build release frío dura ~3-5min; 2min original expiraba.
async function acquireBuildLock(timeoutMs = Number(process.env.BYEBUT_BUILD_LOCK_MS || 25 * 60_000)) {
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
      // Stale-aware igual que el lifecycle lock: si el PID dueño murió,
      // el lock es huérfano y se roba (un rebuild crasheado no puede
      // bloquear todos los builds por 10min).
      try {
        const stale = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
        if (stale?.pid && !pidAlive(stale.pid)) {
          console.log(`[rebuild] cargo-build.lock huérfano de pid ${stale.pid} — robando`);
          rmSync(LOCK_PATH, { force: true });
          continue;
        }
      } catch {
        // lock ilegible → se roba también
        try {
          rmSync(LOCK_PATH, { force: true });
          continue;
        } catch {
          /* ignore */
        }
      }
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

/**
 * Lock de ciclo de vida por sidecar (stop→build→restart→health).
 * Stale-aware: si el PID dueño murió, el lock se considera huérfano y se
 * roba — un rebuild crasheado no puede bloquear el servicio para siempre.
 * `force` (flag --force-rebuild-lock) rompe un lock de un proceso VIVO.
 */
async function acquireLifecycleLock(sidecarName, { timeoutMs = 600_000, force = false } = {}) {
  const lockPath = lifecycleLockPath(sidecarName);
  mkdirSync(RUNTIME_DIR, { recursive: true });
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try {
      const fd = openSync(lockPath, 'wx');
      writeFileSync(
        fd,
        JSON.stringify({ pid: process.pid, sidecar: sidecarName, startedAt: new Date().toISOString() })
      );
      closeSync(fd);
      return () => {
        try {
          rmSync(lockPath, { force: true });
        } catch {
          // ignore
        }
      };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      // Stale check: lock de proceso muerto → robable.
      try {
        const stale = JSON.parse(readFileSync(lockPath, 'utf8'));
        if (!pidAlive(stale.pid) || force) {
          console.log(`[rebuild] lock huérfano/forzado de pid ${stale.pid} — robando ${lockPath}`);
          rmSync(lockPath, { force: true });
          continue;
        }
        console.log(`[rebuild] ${sidecarName} en rebuild por pid ${stale.pid} desde ${stale.startedAt} — esperando...`);
      } catch {
        // lock ilegible → también lo robamos
        rmSync(lockPath, { force: true });
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error(
          `Timeout esperando rebuild lock de ${sidecarName} (${lockPath}). ` +
            `Si el otro proceso sigue vivo, esperá o usá --force-rebuild-lock.`
        );
      }
      await sleep(3000);
    }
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
    windowsHide: true,
    ...opts,
  });
  return res.status === 0;
}

/** Como run() pero capturando stdout+stderr — para inspeccionar el motivo
 *  exacto de un fallo de cargo (lock de exe vs error de compilación). */
function runCapture(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: IS_WINDOWS,
    windowsHide: true,
    ...opts,
  });
  return {
    ok: res.status === 0,
    output: `${res.stdout || ''}\n${res.stderr || ''}`,
  };
}

function pm2FindEntry(sidecar) {
  const res = spawnSync('pm2', ['jlist'], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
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
  const exeSuffix = IS_WINDOWS ? '.exe' : '';
  const expectedBin = `${sidecar.bin}${exeSuffix}`.toLowerCase();
  // El slot A del blue-green live corre una COPIA (<bin>-blue.exe), no el
  // output de cargo (<bin>.exe): si corriera el output, `cargo build`
  // fallaría siempre en Windows (exe lockeado) y el deploy caería al
  // fallback de "binario existente" — o sea, rebuilds que no rebuildan.
  // El -green.exe es slot B y no aplica acá.
  const expectedBlueBin = `${sidecar.bin}-blue${exeSuffix}`.toLowerCase();
  const byBin = processes.filter((entry) => {
    const env = entry.pm2_env;
    if (typeof env?.pm_exec_path !== 'string') return false;
    const base = env.pm_exec_path.split(/[\\/]/).at(-1).toLowerCase();
    return base === expectedBin || base === expectedBlueBin;
  });
  // Match exacto por cwd primero; si la app fue recreada con otro cwd
  // (dev.mjs, pm2 start manual), el basename del exe ya es único por
  // sidecar — se acepta como fallback.
  return (
    byBin.find((entry) => {
      const env = entry.pm2_env;
      return typeof env?.pm_cwd === 'string' && resolve(env.pm_cwd).toLowerCase() === expectedCwd;
    }) ??
    byBin[0] ??
    null
  );
}

function pm2ProcessName(sidecar) {
  return pm2FindEntry(sidecar)?.name ?? null;
}

function pm2ProcessEnv(sidecar) {
  return pm2FindEntry(sidecar)?.pm2_env?.env ?? {};
}

// ── Lease de servicio vía Nervio (:8080) ────────────────────────────────
// Un rebuild es un "write" sobre un servicio: se declara como write_intent
// sobre el path pseudo `svc:<nombre>` — la médula lo trata como cualquier
// path (paths_overlap), rechaza si otro lease vivo lo tiene, y expira por
// TTL (BYEBUT_NERVIO_INTENT_TTL_SECS, default 3h). Release = evento
// `implement` con el mismo task id. Cero cambios en Rust: es convención.
const NERVIO_URL = (process.env.BYEBUT_NERVIO_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const LEASE_DISABLED = /^(off|0|false|no)$/i.test(process.env.BYEBUT_REBUILD_LEASE ?? '');

function nervioPost(pathname, body) {
  return new Promise((resolveReq, rejectReq) => {
    const u = new URL(NERVIO_URL + pathname);
    const mod = u.protocol === 'https:' ? httpsRequest : request;
    const req = mod(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method: 'POST',
        timeout: 5000,
        headers: {
          'Content-Type': 'application/json',
          ...(apiKeyGlobal ? { 'x-sidecar-key': apiKeyGlobal } : {}),
          ...(apiKeyGlobal ? sidecarSignatureHeaders('POST', u.pathname, apiKeyGlobal) : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolveReq({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolveReq({ status: res.statusCode, body: null });
          }
        });
      }
    );
    req.on('error', rejectReq);
    req.on('timeout', () => {
      req.destroy();
      rejectReq(new Error('timeout'));
    });
    req.end(JSON.stringify(body));
  });
}

function nervioGet(pathname) {
  return new Promise((resolveReq, rejectReq) => {
    const u = new URL(NERVIO_URL + pathname);
    const mod = u.protocol === 'https:' ? httpsRequest : request;
    const req = mod(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: 'GET',
        timeout: 5000,
        headers: {
          ...(apiKeyGlobal ? { 'x-sidecar-key': apiKeyGlobal } : {}),
          ...(apiKeyGlobal ? sidecarSignatureHeaders('GET', u.pathname, apiKeyGlobal) : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolveReq({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolveReq({ status: res.statusCode, body: null });
          }
        });
      }
    );
    req.on('error', rejectReq);
    req.on('timeout', () => {
      req.destroy();
      rejectReq(new Error('timeout'));
    });
    req.end();
  });
}

/**
 * Reaper de leases huérfanos: si un rebuild murió sin liberar su lease
 * (crash, kill, bug), el task id lleva el PID (`rebuild-<svc>-<pid>-<ts>`)
 * — si ese PID ya no existe, el lease es basura y se libera con un
 * `implement` sintético. Solo toca tasks con prefijo `rebuild-`.
 */
async function reapStaleServiceLeases(sidecarName, ownTask) {
  const svcPath = `svc:${sidecarName}`;
  const res = await nervioGet('/api/swarm/nervio/audit?limit=400');
  const events = res.body?.events ?? [];
  const state = new Map(); // task -> { intent, released }
  for (const ev of events) {
    if (ev.kind !== 'write_intent' && ev.kind !== 'implement') continue;
    if (!(ev.paths ?? []).includes(svcPath)) continue;
    const t = ev.task;
    if (!t || t === ownTask) continue;
    const cur = state.get(t) ?? { intent: false, released: false };
    if (ev.kind === 'write_intent') cur.intent = true;
    else cur.released = true;
    state.set(t, cur);
  }
  for (const [task, st] of state) {
    if (!st.intent || st.released || !task.startsWith('rebuild-')) continue;
    const pid = Number(task.split('-').at(-2));
    if (!Number.isInteger(pid) || pidAlive(pid)) continue;
    console.log(`[rebuild] lease huérfano detectado (pid ${pid} muerto, task ${task}) — liberando`);
    await nervioPost('/api/swarm/nervio/event', {
      from: 'hook:rebuild',
      kind: 'implement',
      task,
      paths: [svcPath],
      note: `reaped stale service lease (owner pid ${pid} dead)`,
    });
  }
}

let apiKeyGlobal = '';

/**
 * Pide el lease `svc:<sidecar>` a la médula. Reintenta mientras esté
 * tomado (otro rebuild en curso). Devuelve función release() o null si
 * el lease está desactivado/Nervio inalcanzable (fail-open con aviso —
 * un dev tool no puede quedar bloqueado por el sistema nervioso caído).
 */
async function acquireServiceLease(sidecarName, timeoutMs = 600_000) {
  if (LEASE_DISABLED) return null;
  const task = `rebuild-${sidecarName}-${process.pid}-${Date.now().toString(36)}`;
  const deadline = Date.now() + timeoutMs;
  let warned = false;
  let lastReap = 0;
  while (true) {
    try {
      const res = await nervioPost('/api/swarm/nervio/event', {
        from: 'hook:rebuild',
        kind: 'write_intent',
        task,
        paths: [`svc:${sidecarName}`],
        note: `service lease: rebuild ${sidecarName}`,
      });
      const decisions = res.body?.decisions ?? [];
      const rejected = decisions.find((d) => d.kind === 'reject');
      if (!rejected) {
        console.log(`[rebuild] lease Nervio adquirido: svc:${sidecarName} (task ${task})`);
        return async () => {
          try {
            await nervioPost('/api/swarm/nervio/event', {
              from: 'hook:rebuild',
              kind: 'implement',
              task,
              paths: [`svc:${sidecarName}`],
              note: `service lease released: rebuild ${sidecarName}`,
            });
          } catch (e) {
            // el TTL de la médula libera el lease igual — no es crítico,
            // pero se loguea porque un lease vivo bloquea a otros rebuilds.
            console.log(`[rebuild] WARN: no se pudo liberar lease Nervio (${e?.message ?? e}) — el reaper/TTL lo limpia`);
          }
        };
      }
      if (!warned) {
        console.log(`[rebuild] svc:${sidecarName} tiene lease vivo (${rejected.reasons?.[0] ?? 'conflicto'}) — esperando turno...`);
        warned = true;
      }
      if (Date.now() - lastReap > 30_000) {
        lastReap = Date.now();
        try {
          await reapStaleServiceLeases(sidecarName, task);
        } catch {
          // el audit es best-effort — el TTL de la médula sigue de respaldo
        }
      }
    } catch (e) {
      console.log(`[rebuild] WARN: Nervio inalcanzable (${e.message}) — rebuild SIN lease (degradado)`);
      return null;
    }
    if (Date.now() > deadline) {
      throw new Error(`Timeout esperando lease Nervio de svc:${sidecarName} (${Math.round(timeoutMs / 60000)}min).`);
    }
    await sleep(5000);
  }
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
        headers: {
          ...(apiKey ? { 'x-sidecar-key': apiKey } : {}),
          ...(apiKey ? sidecarSignatureHeaders('GET', u.pathname, apiKey) : {}),
        },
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

// ── Blue-green deploy ───────────────────────────────────────────────────
// El servicio sigue UP en el binario viejo durante TODO el build. El
// artefacto nuevo se levanta como "candidato" en un puerto alterno con
// schedulers/event-consumer/observer apagados; solo si pasa health se
// hace el swap pm2 (stop → copy exe → restart, gap ~startup). Si el
// candidato no levanta, el deploy se aborta con el estable intacto.

function sidecarTargetDir(s, release) {
  // TODO el workspace compila a ROOT/target (rust-sidecar es miembro —
  // `cargo metadata` lo confirma; rust-sidecar/target no existe). El
  // special-case anterior buscaba artefactos en un dir inexistente y el
  // fallback de "exe lockeado" nunca encontraba el deps/ fresco → deploys
  // de byebut-sidecar/ws-server abortaban como "sin binario deployable".
  return join(ROOT, 'target', release ? 'release' : 'debug');
}

/** Artefacto fresco deployable tras `cargo build`. Dos ubicaciones reales:
 *  1. deps/<bin_us>.exe y deps/<bin_us>-<hash>.exe (mayoría de crates).
 *  2. build/<pkg>/<metahash>/out/<bin_us>.exe — los paquetes CON build.rs
 *     (rust-sidecar) depositan ahí el exe linkeado; la búsqueda vieja solo
 *     miraba deps/ con prefijo "bin-" y NUNCA matcheaba (bug: deploys del
 *     monolito abortaban como "sin binario deployable" aunque el build
 *     hubiera compilado perfecto — incidente 2026-12-16).
 *  Devuelve el mas nuevo con mtime >= sinceMs-10s. */
function findDepsArtifact(s, release, sinceMs) {
  const targetDir = sidecarTargetDir(s, release);
  const exeSuffix = IS_WINDOWS ? '.exe' : '';
  const binUs = s.bin.replace(/-/g, '_');
  const isArtifact = (f) =>
    f === `${binUs}${exeSuffix}` || (f.startsWith(`${binUs}-`) && f.endsWith(exeSuffix));
  let best = null;
  const consider = (p) => {
    try {
      const st = statSync(p);
      if (st.mtimeMs < sinceMs - 10_000) return;
      if (!best || st.mtimeMs > best.mtimeMs) best = { path: p, mtimeMs: st.mtimeMs };
    } catch {
      /* archivo desapareció entre readdir y stat */
    }
  };
  const scanDir = (dir) => {
    let files;
    try {
      files = readdirSync(dir);
    } catch {
      return;
    }
    for (const f of files) if (isArtifact(f)) consider(join(dir, f));
  };
  scanDir(join(targetDir, 'deps'));
  // build/<pkg>/<metahash>/out/ — 2 niveles fijos, no hace falta recursion.
  const buildDir = join(targetDir, 'build');
  let pkgDirs;
  try {
    pkgDirs = readdirSync(buildDir, { withFileTypes: true });
  } catch {
    pkgDirs = [];
  }
  for (const pkg of pkgDirs) {
    if (!pkg.isDirectory()) continue;
    const pkgPath = join(buildDir, pkg.name);
    let metaDirs;
    try {
      metaDirs = readdirSync(pkgPath, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const meta of metaDirs) {
      if (!meta.isDirectory()) continue;
      scanDir(join(pkgPath, meta.name, 'out'));
    }
  }
  return best?.path ?? null;
}

function releaseExePath(s, release) {
  return join(sidecarTargetDir(s, release), `${s.bin}${IS_WINDOWS ? '.exe' : ''}`);
}

/** Decide qué binario deployar después de `cargo build`:
 *  1. cargo OK → el exe de release.
 *  2. cargo falló SOLO porque el exe final está lockeado por el slot que
 *     sigue corriendo (Windows: "failed to remove file" / os error 5) y
 *     existe artefacto deps/ fresco → ese artefacto (sí tiene el código
 *     nuevo: cargo lo escribe antes del copiado final).
 *  3. mismo lock pero SIN recompilación (build sin cambios → no hay deps
 *     fresco) → el exe existente ES el build correcto; deployarlo rota
 *     slots sin downtime.
 *  4. cualquier otro fallo (error[E…], could not compile) → null: NO se
 *     deploya un binario viejo disfrazado de deploy nuevo. */
function resolveGreenSource(s, release, buildStart, cargo) {
  const exePath = releaseExePath(s, release);
  if (cargo.ok) return { path: exePath };
  const artifact = findDepsArtifact(s, release, buildStart);
  if (artifact) return { path: artifact, note: 'usando artefacto deps/ fresco' };
  // Si el build falló por errores de compilación REALES, el exe existente
  // es código viejo — deployarlo "como si fuera deploy nuevo" fue el bug
  // del binario stale en :8087 (2026-12-13). Abortar con error claro.
  // OJO: no usar /error:/ genérico — "error: failed to remove file" es el
  // propio lock de Windows y no es un error de compilación.
  const compileErr =
    /error\[E\d+\]|could not compile|aborting due to|error: linking with|error: failed to run custom build/i.test(
      cargo.output
    );
  if (compileErr) return null;
  const lockErr = /failed to remove file|Access is denied|os error 5|being used by another process/i.test(cargo.output);
  if (lockErr && existsSync(exePath)) {
    return {
      path: exePath,
      note: 'exe lockeado y sin artefacto fresco ni errores de compilación — deployando binario existente (build sin cambios)',
    };
  }
  return null;
}

function healthUrlForPort(healthUrl, port) {
  const u = new URL(healthUrl);
  u.port = String(port);
  return u.toString();
}

/** checkHealth pega el path tal cual — las URLs de slot/active-routes son
 *  base ("http://127.0.0.1:9084") y sin path devuelven 404 → siempre
 *  "dead". Esto les agrega el pathname del health real del sidecar. */
function healthUrlFromBase(s, baseUrl) {
  const healthPath = new URL(s.health).pathname || '/health';
  return `${String(baseUrl).replace(/\/+$/, '')}${healthPath}`;
}

/** Primer puerto candidato libre: health del sidecar + offset. */
function candidatePort(s) {
  for (const offset of [1000, 500, 100, 20, 7]) {
    const p = s.port + offset;
    try {
      // Puerto candidato "ocupado" si ya responde HTTP sano.
      const occupied = spawnSync('powershell', ['-NoProfile', '-Command',
        `(Test-NetConnection -ComputerName 127.0.0.1 -Port ${p} -InformationLevel Quiet -WarningAction SilentlyContinue)`],
        { encoding: 'utf8', timeout: 8000, windowsHide: true });
      if (occupied.stdout?.trim() !== 'True') return p;
    } catch {
      return p; // si no podemos probar, probamos igual
    }
  }
  return s.port + 1000;
}

/** Detecta qué slot corre env "full" vía `pm2 jlist` (el silent tiene
 *  BYEBUT_EVENTS_CONSUMER=off). Devuelve el slot o null siambiguo/caído. */
function slotActiveByPm2Env(s, slotA, slotB) {
  const res = spawnSync('pm2', ['jlist'], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    timeout: 20_000,
    windowsHide: true,
  });
  if (res.status !== 0) return null;
  let apps;
  try {
    apps = JSON.parse(res.stdout);
  } catch {
    return null;
  }
  const isFull = (pm2Name) => {
    const app = apps.find((a) => a?.name === pm2Name);
    const env = app?.pm2_env?.env ?? {};
    return env.BYEBUT_EVENTS_CONSUMER !== 'off' && env.BYEBUT_OBSERVER !== 'off';
  };
  const aFull = isFull(slotA.pm2);
  const bFull = isFull(slotB.pm2);
  if (aFull === bFull) return null; // ambos iguales → ambiguo
  return aFull ? slotA : slotB;
}

/** Env "silencioso" para el candidato: mismo entorno pm2 pero sin
 *  background work — no consume el stream de eventos, no corre schedulers,
 *  no pisa event-stats.json, no escribe intents Nervio. */
function candidateEnv(pm2env) {
  return {
    ...process.env,
    ...pm2env,
    BYEBUT_EVENTS_CONSUMER: 'off',
    BYEBUT_OBSERVER: 'off',
    BYEBUT_NERVIO_HOOK: 'off',
    BYEBUT_STATS_AUTOSAVE_SECS: '0',
    BYEBUT_STATS_AUTORESTORE: 'off',
    BYEBUT_STATS_FILE: join(RUNTIME_DIR, `green-stats-${Date.now()}.json`),
    BYEBUT_SMOKE_INTERVAL_SECS: '86400',
    BYEBUT_RAG_EVAL_INTERVAL_SECS: '86400',
    BYEBUT_MAINTENANCE_INTERVAL_SECS: '86400',
    BYEBUT_SELF_AUDIT_SECS: '86400',
    BYEBUT_MISSION_SCHEDULE: '',
  };
}

// ── Blue-green "live": slots pm2 + traffic switch ──────────────────────
// En vez de candidate+swap (gap ~startup), el servicio tiene DOS slots
// pm2 permanentes: A (:port, exe <bin>-blue.exe — copia, deja libre el
// output de cargo <bin>.exe) y B (:port+1000, exe <bin>-green.exe). El deploy actualiza el slot STANDBY (silent env),
// health-gate, promueve su URL en .local-runtime/subagent-active.json
// (Express la pinea primera — switch instantáneo), lo refuerza con env
// completo, y silencia al viejo activo. Estado final: activo full-env +
// standby silent-env viejo binario = rollback instantáneo (flip de URL).
//
// Solo para sidecars que (a) aceptan puerto por env y (b) están en la
// whitelist — el resto sigue con blueGreenDeploy (candidate+swap).

const BG_LIVE_DISABLED_ENV = /^(off|0|false|no)$/i.test(process.env.BYEBUT_BG_LIVE ?? '');
let BG_LIVE_DISABLED = BG_LIVE_DISABLED_ENV;
const BG_LIVE_WHITELIST = new Set(
  (process.env.BYEBUT_BG_LIVE_SERVICES ?? 'rust-autonomous-sidecar')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
);
const ACTIVE_ROUTES_PATH = join(RUNTIME_DIR, 'subagent-active.json');

function bgLiveEligible(s, inPm2, restart, release) {
  return inPm2 && restart && release && blueGreenFlag && !BG_LIVE_DISABLED && BG_LIVE_WHITELIST.has(s.name);
}

let blueGreenFlag = true;

function slotPortEnvName(s) {
  // portEnv declarado en dev.mjs (nombre real que lee el binario);
  // fallback heurístico por si falta.
  return s.portEnv ?? `${s.name.toUpperCase().replace(/-/g, '_')}_PORT`;
}

function slotDefs(s, pm2NameA) {
  const exe = IS_WINDOWS ? '.exe' : '';
  const targetDir = sidecarTargetDir(s, true); // release; debug usa blueGreenDeploy
  return [
    {
      key: 'a',
      pm2: pm2NameA,
      port: s.port,
      url: `http://127.0.0.1:${s.port}`,
      exePath: join(targetDir, `${s.bin}-blue${exe}`),
      statsFile: undefined, // default del sidecar
    },
    {
      key: 'b',
      pm2: `${pm2NameA}-green`,
      port: s.port + 1000,
      url: `http://127.0.0.1:${s.port + 1000}`,
      exePath: join(targetDir, `${s.bin}-green${exe}`),
      statsFile: join(RUNTIME_DIR, `event-stats-${s.name}-b.json`),
    },
  ];
}

function readActiveRoute(s) {
  try {
    const parsed = JSON.parse(readFileSync(ACTIVE_ROUTES_PATH, 'utf8'));
    const url = parsed?.active?.[s.name];
    return typeof url === 'string' ? url.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

function writeActiveRoute(s, url) {
  let parsed = { active: {} };
  try {
    parsed = JSON.parse(readFileSync(ACTIVE_ROUTES_PATH, 'utf8'));
    if (typeof parsed?.active !== 'object' || parsed.active === null) parsed.active = {};
  } catch {
    /* archivo nuevo */
  }
  parsed.active[s.name] = url;
  parsed.updated_at = new Date().toISOString();
  parsed.by = 'rebuild-sidecar.mjs';
  writeFileSync(ACTIVE_ROUTES_PATH, JSON.stringify(parsed, null, 2));
}

/** Overrides que convierten un slot en "silent" (standby/failover: sirve
 *  HTTP pero no hace background work). En mode='full' se BORRAN del env
 *  heredado — si no, el env pm2 del slot (que fue silent la vez anterior)
 *  filtra los 'off' al promovido y el activo queda mudo para siempre
 *  (bug real: consumer/observer/schedulers OFF en el slot activo). */
const SILENT_ENV_OVERRIDES = {
  BYEBUT_EVENTS_CONSUMER: 'off',
  BYEBUT_OBSERVER: 'off',
  BYEBUT_NERVIO_HOOK: 'off',
  BYEBUT_STATS_AUTOSAVE_SECS: '0',
  BYEBUT_STATS_AUTORESTORE: 'off',
  BYEBUT_SMOKE_INTERVAL_SECS: '86400',
  BYEBUT_RAG_EVAL_INTERVAL_SECS: '86400',
  BYEBUT_MAINTENANCE_INTERVAL_SECS: '86400',
  BYEBUT_SELF_AUDIT_SECS: '86400',
  BYEBUT_MISSION_SCHEDULE: '',
  // Trainer off: si no, el standby construye el orchestrator completo
  // (68 agentes + Redis + PredictionBridge) en el boot solo para entrenar
  // — trabajo que el standby no debe hacer. Los executes lo construyen
  // on-demand igual.
  BYEBUT_SWARM_TRAINER_INTERVAL_SECS: '0',
  // Schedulers de fondo: el standby NO debe duplicar el trabajo del activo
  // (battery verifier, doc freshness, curriculum, envmesh drift, uptime).
  // Sin estos kill-switches el slot silent corría battery cada 600s +
  // doc-freshness + curriculum 6h en paralelo al activo — doble saturación.
  BYEBUT_BATTERY_VERIFIER: 'off',
  BYEBUT_CURRICULUM: 'off',
  DOC_FRESHNESS: 'off',
  ENVMESH_DRIFT: 'off',
  BYEBUT_UPTIME_INTERVAL_SECS: '0',
};

/** Env del slot: base pm2 (la del app "primario" — pm2FindEntry matchea
 *  por <bin>.exe, el -green.exe no aplica) + overrides de slot/modo. */
function slotEnv(s, slot, mode /* 'silent' | 'full' */) {
  const env = {
    ...pm2ProcessEnv(s),
    HOST: '127.0.0.1',
    [slotPortEnvName(s)]: String(slot.port),
    PORT: String(slot.port),
  };
  if (slot.statsFile) env.BYEBUT_STATS_FILE = slot.statsFile;
  if (mode === 'silent') {
    Object.assign(env, SILENT_ENV_OVERRIDES);
  } else {
    // Full: las keys silent se restauran al valor canónico de dev.mjs
    // (s.env) si existe ahí (ej. BYEBUT_SWARM_TRAINER_INTERVAL_SECS=300),
    // si no se borran → el sidecar usa su default.
    for (const k of Object.keys(SILENT_ENV_OVERRIDES)) {
      if (s.env && k in s.env) env[k] = s.env[k];
      else delete env[k];
    }
    // Full: el env canónico de dev.mjs (s.env) pisa al pm2 heredado.
    // Sin esto, pm2ProcessEnv se auto-hereda entre deploys y valores
    // stale (ej. BATTERY_VERIFIER_INTERVAL_SECS=600) quedan congelados.
    // Se re-aplican puerto/HOST del slot después para no pisar el slot b.
    if (s.env) {
      const { [slotPortEnvName(s)]: _canonicalPort, ...canonical } = s.env;
      Object.assign(env, canonical);
      env[slotPortEnvName(s)] = String(slot.port);
      env.PORT = String(slot.port);
    }
  }
  return env;
}

function pm2AppExists(name) {
  const res = spawnSync('pm2', ['describe', name], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  return res.status === 0 && !/not found|doesn't exist/i.test(res.stdout + res.stderr);
}

/** startOrReload vía ecosystem file temporal — env garantizado (pm2
 *  guarda el env del archivo, no el del caller). OJO: pm2 solo detecta
 *  ecosystem files por nombre (`ecosystem*.config.*`) — un `.cjs` suelto
 *  lo ejecuta como script. Por eso el dir por app + nombre canónico. */
function pm2DeployApp(app) {
  const ecoDir = join(RUNTIME_DIR, 'pm2-eco', app.name);
  mkdirSync(ecoDir, { recursive: true });
  const ecoPath = join(ecoDir, 'ecosystem.config.cjs');
  const eco = `module.exports = { apps: [${JSON.stringify({
    name: app.name,
    cwd: app.cwd,
    script: app.script,
    env: app.env,
  })}] };\n`;
  writeFileSync(ecoPath, eco);
  // delete + start: `startOrReload` crashea en este pm2 (TypeError
  // config.deploy al recargar apps existentes) y `restart` no actualiza
  // env. delete+start es la única vía que garantiza env nuevo.
  spawnSync('pm2', ['delete', app.name], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    windowsHide: true,
  });
  // shell:true concatena args sin escapar — el path tiene espacio
  // ("ByeBut Remix"), va quoteado explícito.
  const ecoArg = IS_WINDOWS ? `"${ecoPath}"` : ecoPath;
  const res = spawnSync('pm2', ['start', ecoArg], {
    cwd: ROOT,
    shell: IS_WINDOWS,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
    windowsHide: true,
  });
  if (res.status !== 0) {
    console.error(`[rebuild] pm2 start ${app.name} falló: ${(res.stderr || res.stdout || '').slice(-400)}`);
    return false;
  }
  return true;
}

async function healthUrlOk(url, apiKey, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkHealth(url, apiKey)) return true;
    await sleep(1000);
  }
  return false;
}

async function blueGreenLiveDeploy(s, apiKey, release, pm2NameA) {
  const buildStart = Date.now();
  const cargoArgs = ['build'];
  if (release) cargoArgs.push('--release');
  if (s.dir === 'rust-sidecar') {
    cargoArgs.push('--manifest-path', 'rust-sidecar/Cargo.toml', '--bin', s.bin);
  } else {
    cargoArgs.push('-p', s.dir);
  }

  console.log(`[rebuild] cargo ${cargoArgs.join(' ')} (blue-green live — slots pm2)...`);
  const cargo = runCapture('cargo', cargoArgs);
  const src = resolveGreenSource(s, release, buildStart, cargo);
  if (!src) {
    const tail = cargo.output.split('\n').filter((l) => /error|Finished/.test(l)).slice(-15).join('\n');
    console.error(`[rebuild] cargo falló y no hay binario deployable para ${s.name} — nada que deployar\n${tail}`);
    return false;
  }
  if (src.note) console.log(`[rebuild] ${src.note}`);
  const greenSource = src.path;
  if (!existsSync(greenSource)) {
    console.error(`[rebuild] No existe el binario fuente ${greenSource}`);
    return false;
  }

  const [slotA, slotB] = slotDefs(s, pm2NameA);
  // Sanidad del puntero: active-routes.json puede quedar apuntando a un
  // slot muerto (promote abortado a mitad, kill manual, crash). Si el URL
  // activo no responde, probar ambos slots y curar el archivo antes de
  // decidir quién es activo — nunca promover "a ciegas" sobre un puntero
  // que no verificamos.
  let activeUrl = readActiveRoute(s);
  if (activeUrl && activeUrl !== slotA.url && activeUrl !== slotB.url) {
    console.log(`[rebuild] active-routes apunta a URL desconocida ${activeUrl} — ignorando`);
    activeUrl = null;
  }
  if (activeUrl && !(await healthUrlOk(healthUrlFromBase(s, activeUrl), apiKey, 20_000))) {
    // 20s y no 10s: bajo carga (RAM >90%) cada check puede tardar segundos
    // y healthUrlOk corta por deadline wall-clock — 10s daban ~2 intentos.
    const aOk = await healthUrlOk(healthUrlFromBase(s, slotA.url), apiKey, 20_000);
    const bOk = aOk ? false : await healthUrlOk(healthUrlFromBase(s, slotB.url), apiKey, 20_000);
    const healed = aOk ? slotA.url : bOk ? slotB.url : null;
    console.log(`[rebuild] active-routes apuntaba a ${activeUrl} (dead) — heal → ${healed ?? 'ningún slot sano'}`);
    if (healed) {
      activeUrl = healed;
      writeActiveRoute(s, healed);
    } else {
      activeUrl = null;
    }
  }
  if (!activeUrl) {
    // Último recurso: el slot "full" se distingue del "silent" por su env
    // (BYEBUT_EVENTS_CONSUMER/OBSERVER no están en 'off'). pm2 jlist da el
    // env real con que corre cada app — verdad sobre qué slot trabaja.
    const envActive = slotActiveByPm2Env(s, slotA, slotB);
    if (envActive) {
      console.log(`[rebuild] sin ruta válida — activo detectado por env pm2: slot ${envActive.key}`);
      activeUrl = envActive.url;
      writeActiveRoute(s, activeUrl);
    }
  }
  activeUrl = activeUrl ?? slotA.url;
  const activeSlot = activeUrl === slotB.url ? slotB : slotA;
  const standbySlot = activeSlot === slotA ? slotB : slotA;
  console.log(`[rebuild] activo=${activeSlot.key}(:${activeSlot.port}) standby=${standbySlot.key}(:${standbySlot.port})`);

  const cwd = join(ROOT, s.cwd ?? s.dir);
  const deployToSlot = async (slot, mode, { copyExe = true, healthTimeoutMs } = {}) => {
    // stop → copy exe → startOrReload con env del modo → health-gate.
    // copyExe=false (silenciar al ex-activo): NO toca el exe — conserva
    // el binario viejo para que el rollback por flip sirva código anterior.
    if (pm2AppExists(slot.pm2)) {
      console.log(`[rebuild] pm2 stop ${slot.pm2} (slot ${slot.key}, ${mode})...`);
      run('pm2', ['stop', slot.pm2]);
      // pm2 reporta 'stopped' antes de que el proceso libere el exe/puerto
      // (Windows tarda en cerrar) — sin esta espera el copyFileSync pega
      // EBUSY y el deploy muere con el tráfico ya flipeado (incidente
      // 2026-12-13, slot green caído).
      if (!(await waitForPortFree(slot.port, 20_000))) {
        console.log(`[rebuild] WARN: :${slot.port} sigue aceptando conexiones tras stop — sigo igual (el retry del copy cubre)`);
      }
    }
    // Self-copy guard: si greenSource ES el exe del slot (no hubo
    // recompilación y el fallback devolvió el mismo archivo), copiarlo
    // sobre sí mismo rompe — el binario ya es el correcto, solo restart.
    // Excepción: copyExe=false asume que el exe del slot ya existe (conserva
    // el binario viejo para rollback) — pero en la migración inicial el
    // slot A estrena <bin>-blue.exe y sin copia el pm2 start falla
    // ("Script not found"). Sin exe previo no hay nada que conservar:
    // se siembra con greenSource (si el build fue nuevo, el standby corre
    // el candidato — rollback degradado un solo ciclo, se corrige solo).
    const needSeed = !copyExe && !existsSync(slot.exePath);
    if ((copyExe || needSeed) && resolve(greenSource) !== resolve(slot.exePath)) {
      if (needSeed) console.log(`[rebuild] slot ${slot.key}: ${slot.exePath} no existía — seed con greenSource`);
      await copyWithRetry(greenSource, slot.exePath, { label: `${s.name} slot-${slot.key}` });
    }
    const okStart = pm2DeployApp({
      name: slot.pm2,
      cwd,
      script: slot.exePath,
      env: slotEnv(s, slot, mode),
    });
    if (!okStart) return false;
    run('pm2', ['save']);
    const healthUrl = healthUrlForPort(s.health, slot.port);
    // 240s default: bajo presión de RAM (watcher + N sidecars) el boot del
    // sidecar llega a ~140s; 90s/180s ya dieron timeouts prematuros.
    const okHealth = await healthUrlOk(healthUrl, apiKey, healthTimeoutMs ?? Number(process.env.BYEBUT_BG_HEALTH_MS || 240_000));
    console.log(`[rebuild] slot ${slot.key} (${mode}) health :${slot.port} → ${okHealth ? 'OK' : 'TIMEOUT'}`);
    return okHealth;
  };

  // 1. Deploy al standby con env silent (candidato validado en caliente).
  if (!(await deployToSlot(standbySlot, 'silent'))) {
    console.error(`[rebuild] standby slot ${standbySlot.key} no levantó — deploy abortado, activo intacto`);
    return false;
  }

  // 2. Promoción: flip del traffic-switch (instantáneo vía Express).
  writeActiveRoute(s, standbySlot.url);
  console.log(`[rebuild] tráfico → ${standbySlot.url} (active-routes actualizado)`);

  // 3. El promovido pasa a env completo (background loops ON). Durante
  //    su restart el failover cubre con el activo viejo.
  console.log(`[rebuild] promoviendo slot ${standbySlot.key} a env completo...`);
  const promoted = await deployToSlot(standbySlot, 'full');
  if (!promoted) {
    // Rollback: el ex-activo nunca se tocó (sigue full-env con binario
    // viejo) — alcanza con devolver la ruta. El standby se FRENA: si el
    // health-gate falló pero el proceso igual levantó, queda un zombie
    // full-env duplicando background work (incidente test 3).
    console.error('[rebuild] promoción falló — rollback de ruta + stop del standby zombie');
    writeActiveRoute(s, activeSlot.url);
    run('pm2', ['stop', standbySlot.pm2]);
    return false;
  }

  // 4. Silenciar al ex-activo (ahora standby): mantiene binario viejo
  //    sirviendo failover sin duplicar background work. SIN copyExe —
  //    su exe sigue siendo el build anterior (rollback real por flip).
  //    Timeout más largo: bajo carga extrema el boot puede pasar los 240s
  //    (observado ~420s con CPU>95%). Si igual no levanta, el deploy NO
  //    falla — el activo ya sirve — pero se grita el warning: sin standby
  //    sano no hay rollback por flip.
  console.log(`[rebuild] silenciando ex-activo slot ${activeSlot.key}...`);
  const standbyOk = await deployToSlot(activeSlot, 'silent', { copyExe: false, healthTimeoutMs: 360_000 });
  if (!standbyOk) {
    console.error(`[rebuild] ⚠ standby :${activeSlot.port} no health-checkó — activo OK pero SIN rollback disponible hasta que levante`);
  }

  console.log(`[rebuild] ${s.name} blue-green LIVE OK — activo :${standbySlot.port} (full), standby :${activeSlot.port} (silent${standbyOk ? '' : ', NO HEALTHY'} , rollback=flip)`);
  return true;
}

async function blueGreenDeploy(s, apiKey, release, pm2Name) {
  const buildStart = Date.now();
  const cargoArgs = ['build'];
  if (release) cargoArgs.push('--release');
  if (s.dir === 'rust-sidecar') {
    cargoArgs.push('--manifest-path', 'rust-sidecar/Cargo.toml', '--bin', s.bin);
  } else {
    cargoArgs.push('-p', s.dir);
  }

  console.log(`[rebuild] cargo ${cargoArgs.join(' ')} (sin frenar pm2 — blue-green)...`);
  const cargo = runCapture('cargo', cargoArgs);

  // Fuente del binario candidato — resolveGreenSource cubre: cargo OK,
  // exe lockeado con artefacto deps/ fresco, y lock sin cambios (exe
  // existente). Un error de compilación real devuelve null y aborta.
  const src = resolveGreenSource(s, release, buildStart, cargo);
  if (!src) {
    const tail = cargo.output.split('\n').filter((l) => /error|Finished/.test(l)).slice(-15).join('\n');
    console.error(`[rebuild] cargo falló y no hay binario deployable para ${s.name} — estable sigue corriendo\n${tail}`);
    return false;
  }
  if (src.note) console.log(`[rebuild] ${src.note}`);
  const greenSource = src.path;
  if (!existsSync(greenSource)) {
    console.error(`[rebuild] No existe el binario fuente ${greenSource}`);
    return false;
  }

  const targetDir = sidecarTargetDir(s, release);
  const greenExe = join(targetDir, `${s.bin}-green${IS_WINDOWS ? '.exe' : ''}`);
  await copyWithRetry(greenSource, greenExe, { label: `${s.name} greenExe` });

  const port = candidatePort(s);
  const env = {
    ...candidateEnv(pm2ProcessEnv(s)),
    PORT: String(port),
    [slotPortEnvName(s)]: String(port),
  };
  const logBase = join(RUNTIME_DIR, `${s.name}-green-${Date.now().toString(36)}`);
  const outFd = openSync(`${logBase}.out.log`, 'a');
  const errFd = openSync(`${logBase}.err.log`, 'a');
  const child = spawn(greenExe, [], {
    cwd: join(ROOT, s.cwd ?? s.dir),
    env,
    stdio: ['ignore', outFd, errFd],
    // Sin windowsHide el binario console abre una ventana visible que
    // persiste durante todo el health-gate y el deploy.
    windowsHide: true,
  });
  console.log(`[rebuild] candidato ${s.name} en :${port} (pid ${child.pid}) — health-gate...`);

  const candidateHealth = healthUrlForPort(s.health, port);
  const deadline = Date.now() + 90_000;
  let healthy = false;
  while (Date.now() < deadline) {
    if (await checkHealth(candidateHealth, apiKey)) {
      healthy = true;
      break;
    }
    if (child.exitCode !== null) break;
    await sleep(1000);
  }

  if (!healthy) {
    child.kill();
    console.error(`[rebuild] candidato ${s.name} NO pasó health en :${port} — deploy abortado, estable intacto (logs: ${logBase}.*)`);
    return false;
  }
  console.log(`[rebuild] candidato healthy en :${port} — swapeando...`);

  // Backup del exe estable para rollback.
  const exePath = releaseExePath(s, release);
  const backupDir = join(RUNTIME_DIR, 'rollback');
  mkdirSync(backupDir, { recursive: true });
  const backupPath = join(backupDir, `${s.name}-${Date.now().toString(36)}${IS_WINDOWS ? '.exe' : ''}`);
  try {
    copyFileSync(exePath, backupPath);
  } catch (e) {
    console.log(`[rebuild] WARN: no se pudo backup del exe (${e.message}) — rollback limitado`);
  }

  child.kill();
  console.log(`[rebuild] pm2 stop ${pm2Name}...`);
  if (!run('pm2', ['stop', pm2Name])) {
    console.error(`[rebuild] no se pudo detener ${pm2Name} — estable sigue con binario viejo`);
    return false;
  }
  // El proceso puede seguir liberando el exe un rato después del stop —
  // esperar puerto libre + retry en el copy (mismo fix EBUSY que slots).
  await waitForPortFree(s.port, 20_000);
  try {
    await installExe(greenExe, exePath, { label: `${s.name} swap` });
  } catch (e) {
    console.error(`[rebuild] no se pudo copiar el binario nuevo sobre ${exePath}: ${e.message} — reintentando pm2 restart con exe actual`);
    run('pm2', ['restart', pm2Name]);
    return false;
  }
  if (!run('pm2', ['restart', pm2Name])) {
    console.error(`[rebuild] pm2 restart falló — intentando rollback...`);
    if (existsSync(backupPath)) await installExe(backupPath, exePath, { label: `${s.name} rollback` });
    run('pm2', ['restart', pm2Name]);
    return false;
  }

  const okHealth = await waitForHealth(s, apiKey, 90_000);
  if (okHealth) {
    console.log(`[rebuild] ${s.name} blue-green OK — nuevo binario sirviendo en :${s.port}`);
    return true;
  }

  // Rollback: restaurar exe backup y reiniciar.
  console.error(`[rebuild] ${s.name} no levantó tras el swap — rollback a ${backupPath}`);
  if (existsSync(backupPath)) {
    await installExe(backupPath, exePath, { label: `${s.name} rollback` });
    run('pm2', ['restart', pm2Name]);
    const rolledBack = await waitForHealth(s, apiKey, 60_000);
    console.log(`[rebuild] rollback ${rolledBack ? 'OK — estable restaurado' : 'FALLÓ — revisar pm2 logs'}`);
  }
  return false;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Uso: node scripts/setup/rebuild-sidecar.mjs <nombre...> [--debug] [--no-restart] [--list] [--force-rebuild-lock]');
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
  const blueGreen = !args.includes('--no-bluegreen');
  blueGreenFlag = blueGreen;
  if (args.includes('--no-bg-live')) BG_LIVE_DISABLED = true;
  const forceLock = args.includes('--force-rebuild-lock');
  const names = args.filter((a) => !a.startsWith('--'));
  const targets = resolveSidecars(names);
  const apiKey = loadSidecarKey();
  apiKeyGlobal = apiKey;

  await acquireBuildLock();
  process.on('SIGINT', () => {
    releaseBuildLock();
    process.exit(130);
  });

  try {
    for (const s of targets) {
      // Lock de ciclo de vida por sidecar: serializa stop→build→restart→
      // health entre procesos/agentes concurrentes (el cargo-build.lock
      // global sigue cubriendo la fase cargo build dentro del try).
      const releaseLifecycle = await acquireLifecycleLock(s.name, { force: forceLock });
      // Lease distribuido en Nervio: serializa rebuilds del mismo servicio
      // ENTRE máquinas/procesos (el lock local solo cubre esta máquina).
      const releaseLease = await acquireServiceLease(s.name);
      try {
        const pm2Name = pm2ProcessName(s);
        const inPm2 = Boolean(pm2Name);

        // Blue-green: build con el servicio UP, candidato en puerto
        // alterno, swap solo si pasa health. --no-bluegreen fuerza el
        // flujo clásico (stop → build → restart). Dentro de blue-green,
        // los servicios whitelisted usan slots pm2 + traffic-switch
        // (zero-downtime real); el resto candidate+swap.
        if (inPm2 && restart && blueGreen) {
          const ok = bgLiveEligible(s, inPm2, restart, release)
            ? await blueGreenLiveDeploy(s, apiKey, release, pm2Name)
            : await blueGreenDeploy(s, apiKey, release, pm2Name);
          if (!ok) process.exitCode = 1;
          continue;
        }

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
          process.exitCode = 1;
          continue;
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
      } finally {
        if (releaseLease) await releaseLease();
        releaseLifecycle();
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
