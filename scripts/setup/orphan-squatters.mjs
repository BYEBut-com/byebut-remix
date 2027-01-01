#!/usr/bin/env node
/**
 * orphan-squatters.mjs — detector de procesos huérfanos ocupando puertos/recursos.
 *
 * Nace del incidente 2026-12: un `rust-sidecar-core.exe` DEBUG quedó huérfano
 * (fuera de pm2, padre muerto) ocupando :8091 — el health respondía 200 con un
 * binario stale y el pm2 canónico figuraba stopped. session-check lo veía
 * "healthy" y auto-remediate no lo veía (solo mira pm2). Este módulo cierra
 * ese punto ciego: escucha TCP → pid → exe, y clasifica quién es legítimo.
 *
 * "Managed" (legítimo, no se toca) = unión de:
 *   - pids de `pm2 jlist` (todas las apps)
 *   - pids registrados en .local-runtime/{devup-*,services-*,sidecars-*}.json
 *     (dev.mjs up / start-local / start-all-sidecars — corren fuera de pm2)
 *   - cualquier ANCESTRO de un pid managed (el exe hijo del wrapper cmd de
 *     dev.mjs tiene ParentProcessId = pid registrado del cmd)
 *
 * INVARIANTE DE SEGURIDAD: si `pm2 jlist` falla (timeout, pm2 caído), el
 * inventario managed queda INCOMPLETO — todo proceso pm2 parece huérfano.
 * En ese caso `managedComplete=false` y ningún squatter es killable (solo
 * detección + escalación). Sin esto, un flap de pm2 jlist bajo carga
 * producía un kill-loop: taskkill mataba apps pm2 legítimas → pm2 las
 * revivía con pid nuevo → la siguiente pasada las mataba otra vez
 * (incidente 2026-12-31: ~60 orphan_kill/24h sobre :3100/:4040/:8080/:8083,
 * web en crash-loop, byebut-api ↺289). pm2 AUSENTE del PATH es distinto:
 * no hay apps pm2 que proteger → Set vacío, managed completo.
 *
 * Clasificación de listeners no-managed:
 *   - repo_binary_on_service_port: exe del repo en target\{debug,release}
 *     escuchando un puerto de servicio → `killable` (auto-remediate lo mata;
 *     el canónico siempre es pm2 o un state file — un binario de build
 *     ocupando puerto de servicio es por definición no-canónico)
 *   - repo_process_on_service_port: proceso del repo (exe en root o cmdline
 *     con entrypoint de servicio conocido: next/express/scribe/dev.mjs) en
 *     puerto de servicio → killable SOLO si el cmdline matchea un
 *     entrypoint conocido; si no, detección sin kill
 *   - foreign_on_service_port: exe ajeno al repo en puerto de servicio →
 *     detección + escalación (no se mata nada que no sea nuestro)
 *   - repo_unmanaged_listener: exe del repo en puerto NO de servicio →
 *     detección solamente (puede ser un run manual legítimo)
 *
 * Resource hogs: exe de target\{debug,release} no-managed con RSS >
 * BYEBUT_ORPHAN_RSS_MB → detección + escalación (no kill: podría ser build).
 *
 * Uso:
 *   node scripts/setup/orphan-squatters.mjs --once   # reporte de una pasada
 *   import { detectSquatters } from './orphan-squatters.mjs'
 *
 * Env:
 *   BYEBUT_ORPHAN_KILL=off     desactiva el kill automático (detección sigue)
 *   BYEBUT_ORPHAN_RSS_MB=1024  umbral RSS para resource hogs
 *
 * Solo Windows por ahora (netstat + Win32_Process). Otros OS → available:false.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const IS_WIN = process.platform === 'win32';

// Puertos del stack web + scribe: no son sidecars Rust pero son servicios
// canónicos pm2 igual. Incidente 2026-12-14: `next dev` y `server/index.ts`
// huérfanos (padre muerto, fuera de state files) ocuparon :3100/:3102 —
// pm2 byebut-landing/byebut-api crash-loop EADDRINUSE hasta max_restarts y
// la web quedaba "caída" aunque el puerto respondía 200 (health daba verde
// con el binario equivocado). Ahora se detectan por cmdline y se matan.
export const WEB_SERVICE_PORTS = new Set([3100, 3102, 8790]);
export const SERVICE_PORTS = new Set([...SIDECARS.map((s) => s.port), ...WEB_SERVICE_PORTS]);
export const KILL_ENABLED = !/^(off|0|false|no)$/i.test(process.env.BYEBUT_ORPHAN_KILL ?? '');
const RSS_HOG_BYTES = Number(process.env.BYEBUT_ORPHAN_RSS_MB || 1024) * 1024 * 1024;

// ---------- parsing puro (testeable) ----------

/** netstat -ano -p tcp → [{port, pid}] solo líneas LISTENING TCP. */
export function parseNetstatListening(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i.exec(line);
    if (m) out.push({ port: Number(m[1]), pid: Number(m[2]) });
  }
  return out;
}

/** exePath dentro del repo (case-insensitive en Windows, normaliza slashes). */
export function isInsideRoot(exePath, root = ROOT) {
  if (typeof exePath !== 'string' || !exePath) return false;
  const norm = (p) => p.replace(/\//g, sep).toLowerCase();
  const e = norm(exePath);
  const r = norm(root.endsWith(sep) ? root : root + sep);
  return e.startsWith(r);
}

/** Binario compilado por cargo: <algo>\target\{debug|release}\<bin>[.exe]. */
export function isRepoBinary(exePath) {
  return /[\\/]target[\\/](debug|release)[\\/][^\\/]+$/i.test(String(exePath ?? ''));
}

/** cmdline referencia el repo (node.exe/scrips viven fuera del root). */
export function cmdlineInRoot(cmdline, root = ROOT) {
  if (typeof cmdline !== 'string' || !cmdline) return false;
  const norm = (p) => p.replace(/\//g, '\\').toLowerCase();
  const c = norm(cmdline);
  const r = norm(root.endsWith('\\') ? root : root + '\\');
  return c.includes(r) || c.includes(norm(root).replace(/\\$/, ''));
}

/**
 * El cmdline corresponde a un entrypoint de servicio conocido del stack
 * (next dev/start, Express, scribe daemon, dev.mjs). Solo estos procesos
 * node-style son killable en puertos de servicio — un `node script-cualquiera.js`
 * del usuario en :3100 también es squatter, pero ante la duda se escala.
 */
export function isRepoServiceCmdline(cmdline, root = ROOT) {
  if (!cmdlineInRoot(cmdline, root)) return false;
  return /next[\\/]dist[\\/]|server[\\/]index\.ts|agent-observer[\\/]daemon\.mjs|start-local\.mjs|setup[\\/]dev\.mjs/i.test(
    String(cmdline)
  );
}

/**
 * Clasifica listeners. `procs`: Map pid → {exe, parentPid, rssBytes}.
 * `managedPids`: Set de pids legítimos (pm2 + state files).
 * Devuelve squatters con flags; NO mata nada — eso lo decide el caller.
 */
export function classifySquatters({ listeners, procs, managedPids, servicePorts = SERVICE_PORTS, root = ROOT, killEnabled = KILL_ENABLED, managedComplete = true }) {
  const isManaged = (pid) => {
    let cur = pid;
    for (let depth = 0; depth < 12 && Number.isInteger(cur) && cur > 0; depth += 1) {
      if (managedPids.has(cur)) return true;
      cur = procs.get(cur)?.parentPid ?? -1;
    }
    return false;
  };

  const seen = new Set();
  const squatters = [];
  for (const l of listeners) {
    const key = `${l.pid}:${l.port}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (isManaged(l.pid)) continue;

    const proc = procs.get(l.pid);
    const exe = proc?.exe ?? null;
    const cmdline = proc?.cmdline ?? null;
    // Pertenencia al repo: por exe (binarios cargo) O por cmdline (node.exe
    // corre scripts del repo desde Program Files — el exe no delata nada).
    const inRoot = isInsideRoot(exe, root) || cmdlineInRoot(cmdline, root);
    const svcPort = servicePorts.has(l.port);
    if (!inRoot && !svcPort) continue; // ni nuestro ni de un servicio nuestro

    let kind;
    let killable = false;
    if (!inRoot) {
      kind = 'foreign_on_service_port';
    } else if (svcPort) {
      kind = isRepoBinary(exe)
        ? 'repo_binary_on_service_port'
        : 'repo_process_on_service_port';
      // Killable: binario de build del repo, o proceso node con cmdline de
      // servicio conocido (next/express/scribe/dev.mjs). Otros procesos del
      // repo en puerto de servicio → warn sin kill.
      killable =
        kind === 'repo_binary_on_service_port' || isRepoServiceCmdline(cmdline, root);
    } else {
      kind = 'repo_unmanaged_listener';
    }
    squatters.push({
      pid: l.pid,
      port: l.port,
      exe,
      cmdline: proc?.cmdline ?? null,
      rssBytes: proc?.rssBytes ?? null,
      parentPid: proc?.parentPid ?? null,
      kind,
      servicePort: svcPort,
      killable: killable && killEnabled && managedComplete,
    });
  }
  return squatters;
}

/** Exes de target\{debug,release} no-managed con RSS > umbral. */
export function classifyResourceHogs({ procs, managedPids, root = ROOT, rssThreshold = RSS_HOG_BYTES }) {
  const isManaged = (pid) => {
    let cur = pid;
    for (let depth = 0; depth < 12 && Number.isInteger(cur) && cur > 0; depth += 1) {
      if (managedPids.has(cur)) return true;
      cur = procs.get(cur)?.parentPid ?? -1;
    }
    return false;
  };
  const hogs = [];
  for (const [pid, proc] of procs) {
    if (!isRepoBinary(proc.exe) || !isInsideRoot(proc.exe, root)) continue;
    if (isManaged(pid)) continue;
    if ((proc.rssBytes ?? 0) <= rssThreshold) continue;
    hogs.push({ pid, exe: proc.exe, rssBytes: proc.rssBytes, kind: 'repo_resource_hog' });
  }
  return hogs;
}

// ---------- recolección de facts (OS) ----------

/** Pids registrados por los runners no-pm2 (dev.mjs up, start-local, etc.). */
export function managedPidsFromStateFiles(runtimeDir = RUNTIME_DIR) {
  const pids = new Set();
  const collect = (node) => {
    if (Array.isArray(node)) return node.forEach(collect);
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'pid' && Number.isInteger(v) && v > 0) pids.add(v);
        else collect(v);
      }
    }
  };
  try {
    for (const f of readdirSync(runtimeDir)) {
      if (/^bicc-service-\d+\.pid$/.test(f)) {
        try {
          const pid = Number(readFileSync(join(runtimeDir, f), 'utf8').trim());
          if (Number.isInteger(pid) && pid > 0) pids.add(pid);
        } catch { /* pid file ilegible */ }
        continue;
      }
      if (!/^(devup-.+|services-.+|sidecars-.+)\.json$/.test(f)) continue;
      try {
        collect(JSON.parse(readFileSync(join(runtimeDir, f), 'utf8')));
      } catch { /* state file corrupto — se ignora */ }
    }
  } catch { /* sin runtime dir */ }
  return pids;
}

function pm2ManagedPids() {
  const isWin = process.platform === 'win32';
  const res = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pm2 jlist'], { encoding: 'utf8', timeout: 20000, windowsHide: true })
    : spawnSync('pm2', ['jlist'], { encoding: 'utf8', timeout: 20000 });
  if (res.error || res.status !== 0) {
    // pm2 ausente del PATH ("not recognized") = no hay apps pm2 que
    // proteger → inventario managed completo con Set vacío. Cualquier otro
    // fallo (timeout, pm2 caído, JSON roto) = inventario INCOMPLETO → null.
    const out = `${res.stdout ?? ''}${res.stderr ?? ''}`;
    if (/not recognized|no se reconoce|no es reconocido/i.test(out)) return new Set();
    return null;
  }
  try {
    const list = JSON.parse(res.stdout);
    return new Set(list.map((p) => p.pid ?? p.pm2_env?.pid).filter((n) => Number.isInteger(n) && n > 0));
  } catch {
    return null;
  }
}

/** Procesos Windows vía CIM: pid → {exe, parentPid, rssBytes, cmdline}. */
function windowsProcesses() {
  const ps =
    "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,ExecutablePath,CommandLine,WorkingSetSize | ConvertTo-Json -Compress -Depth 2";
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    encoding: 'utf8',
    timeout: 45000,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error || res.status !== 0) return null;
  try {
    const arr = JSON.parse(res.stdout);
    const list = Array.isArray(arr) ? arr : [arr];
    const map = new Map();
    for (const p of list) {
      const pid = Number(p.ProcessId);
      if (!Number.isInteger(pid) || pid <= 0) continue;
      map.set(pid, {
        exe: typeof p.ExecutablePath === 'string' ? p.ExecutablePath : null,
        parentPid: Number(p.ParentProcessId) || null,
        rssBytes: Number(p.WorkingSetSize) || 0,
        cmdline: typeof p.CommandLine === 'string' ? p.CommandLine.slice(0, 300) : null,
      });
    }
    return map;
  } catch {
    return null;
  }
}

function netstatListeners() {
  const res = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  if (res.error || res.status !== 0) return null;
  return parseNetstatListening(res.stdout);
}

/**
 * Recolecta facts del OS. Devuelve {available, listeners, procs, managedPids}
 * o {available:false, note} — nunca tira: la detección no debe romper el loop.
 */
export async function collectFacts() {
  if (!IS_WIN) return { available: false, note: 'orphan-squatters solo soporta Windows por ahora' };
  const [listeners, procs, pm2Set] = [netstatListeners(), windowsProcesses(), pm2ManagedPids()];
  if (!listeners || !procs) {
    return { available: false, note: 'no se pudieron leer netstat/procesos' };
  }
  const managedPids = new Set([...(pm2Set ?? []), ...managedPidsFromStateFiles()]);
  return { available: true, listeners, procs, managedPids, pm2Available: pm2Set !== null };
}

/** API principal: squatters + resource hogs del momento. */
export async function detectSquatters() {
  const facts = await collectFacts();
  if (!facts.available) return { ...facts, squatters: [], resourceHogs: [] };
  return {
    available: true,
    pm2Available: facts.pm2Available,
    squatters: classifySquatters({ ...facts, managedComplete: facts.pm2Available !== false }),
    resourceHogs: classifyResourceHogs(facts),
    stats: {
      listeners: facts.listeners.length,
      processes: facts.procs.size,
      managedPids: facts.managedPids.size,
    },
  };
}

/** Mata un pid y su árbol (Windows). Solo lo llama auto-remediate con killable. */
export function killProcessTree(pid) {
  if (!IS_WIN || !Number.isInteger(pid) || pid <= 0) return false;
  const res = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
    encoding: 'utf8',
    timeout: 15000,
    windowsHide: true,
  });
  return res.status === 0;
}

// ---------- CLI ----------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await detectSquatters();
  if (!r.available) {
    console.log(`[orphan-squatters] no disponible: ${r.note}`);
    process.exit(0);
  }
  console.log(
    `[orphan-squatters] ${r.squatters.length} squatters · ${r.resourceHogs.length} resource hogs ` +
      `(listeners:${r.stats.listeners} procs:${r.stats.processes} managed:${r.stats.managedPids})`
  );
  for (const s of r.squatters) {
    console.log(`  ${s.killable ? 'KILL' : 'warn'} ${s.kind} :${s.port} pid:${s.pid} ${s.exe ?? '(sin exe)'}${s.exe ? '' : ` cmd:${s.cmdline ?? '?'}`}`);
  }
  for (const h of r.resourceHogs) {
    console.log(`  hog ${h.kind} pid:${h.pid} rss:${Math.round(h.rssBytes / 1048576)}MB ${h.exe}`);
  }
}
