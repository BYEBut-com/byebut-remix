#!/usr/bin/env node
/**
 * auto-remediate.mjs — "paquete de logística" del stack ByeBut.
 *
 * Loop vigilante que DETECTA fallos de infra y los RESUELVE antes de que
 * lleguen al humano. Cada detección es un "paquete" con tracking id en
 * `.local-runtime/remediation-ledger.jsonl` (append-only): qué se detectó,
 * qué acción se tomó, resultado de la verificación post-acción.
 *
 * Política v1 (solo acciones SEGURAS e idempotentes):
 *   - pm2 app 'errored' o zombie (online con pid muerto) → pm2 restart
 *   - web :3100/:3102 down y su pm2 app no-online → pm2 restart
 *   - sidecar /health down → SOLO actúa si su pm2 está errored/stopped;
 *     si está online pero unhealthy NO se toca (puede estar cargando
 *     modelos o bajo presión de RAM — restart lo empeora; los watchers
 *     blue-green ya cubren rebuilds)
 *   - Postgres/Redis/docker caídos → se loguea escalated (no se reinicia
 *     infraestructura que no es pm2)
 *
 * Anti-flap: cooldown por target (default 15min) + máx N acciones por tick.
 * Un paquete que no se resuelve tras la acción queda 'escalated' en el
 * ledger — esa es la cola que un agente/agente-humano retoma.
 *
 * Uso:
 *   node scripts/setup/auto-remediate.mjs            # loop (pm2)
 *   node scripts/setup/auto-remediate.mjs --once     # un solo sweep
 *   node scripts/setup/auto-remediate.mjs --status   # resumen del ledger
 *
 * Env:
 *   BYEBUT_AUTO_REMEDIATE=off        kill-switch
 *   BYEBUT_AUTO_REMEDIATE_INTERVAL_SECS  default 90
 *   BYEBUT_AUTO_REMEDIATE_COOLDOWN_SECS  default 900
 *   BYEBUT_AUTO_REMEDIATE_MAX_ACTIONS   default 3 por tick
 */

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';
import { isHealthyScheduledIdle, isFailedCronRun, isCronJob } from './pm2-health.mjs';
import { detectSquatters, killProcessTree } from './orphan-squatters.mjs';
import { sidecarSignatureHeaders } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const LEDGER_PATH = join(RUNTIME_DIR, 'remediation-ledger.jsonl');
const ACTIVE_ROUTES_PATH = join(RUNTIME_DIR, 'subagent-active.json');

const INTERVAL_SECS = Number(process.env.BYEBUT_AUTO_REMEDIATE_INTERVAL_SECS || 90);
const COOLDOWN_MS = Number(process.env.BYEBUT_AUTO_REMEDIATE_COOLDOWN_SECS || 900) * 1000;
const MAX_ACTIONS = Number(process.env.BYEBUT_AUTO_REMEDIATE_MAX_ACTIONS || 3);
const DISABLED = /^(off|0|false|no)$/i.test(process.env.BYEBUT_AUTO_REMEDIATE ?? '');

// ── RAM Sentinel ──────────────────────────────────────────────────────
// Bajo presión crítica de memoria duerme el slot STANDBY blue-green
// (~650-750MB: sirve rollback instantáneo pero no tráfico — el activo lo
// marca .local-runtime/subagent-active.json). Al normalizarse la RAM lo
// revive solo (histéresis). El marcador .local-runtime/pressure-sleep.json
// evita que la detección pm2_stopped lo escale como stop intencional.
// El próximo rebuild-sidecar deploy lo revive igual (deployToSlot hace
// pm2 stop/start sobre el slot, esté o no dormido).
//   BYEBUT_RAM_SENTINEL=off      desactiva
//   BYEBUT_RAM_FREE_CRIT_PCT     % RAM libre que dispara sleep (default 10)
//   BYEBUT_RAM_FREE_OK_PCT       % RAM libre que dispara wake (default 15)
const RAM_SENTINEL_DISABLED = /^(off|0|false|no)$/i.test(process.env.BYEBUT_RAM_SENTINEL ?? '');
const RAM_CRIT_FREE_PCT = Number(process.env.BYEBUT_RAM_FREE_CRIT_PCT || 10);
const RAM_OK_FREE_PCT = Number(process.env.BYEBUT_RAM_FREE_OK_PCT || 15);
const PRESSURE_MARKER_PATH = join(RUNTIME_DIR, 'pressure-sleep.json');

// Slots blue-green live (rebuild-sidecar.mjs, BG_LIVE_WHITELIST): A = pm2
// base en :port con exe -blue.exe, B = <pm2>-green en :port+1000. Solo
// rust-autonomous-sidecar está en la whitelist hoy.
const BG_LIVE_SLOTS = [
  { canonical: 'rust-autonomous-sidecar', app: 'byebut-autonomous-sidecar', port: 8084 },
  { canonical: 'rust-autonomous-sidecar', app: 'byebut-autonomous-sidecar-green', port: 9084 },
];

function readPressureMarker() {
  try {
    return JSON.parse(readFileSync(PRESSURE_MARKER_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function standbySlot() {
  const active = readActiveRoutes()['rust-autonomous-sidecar'];
  let activePort = null;
  try {
    activePort = active ? Number(new URL(active).port) : null;
  } catch { /* url rara → null */ }
  // Standby = el slot que NO es el activo. Sin ruta activa clara se asume
  // el slot A (:8084) — es el standby por convención (fallback del
  // resolver es :8084 solo cuando no hay archivo).
  return BG_LIVE_SLOTS.find((s) => s.port !== activePort) ?? BG_LIVE_SLOTS[0];
}

const ONCE = process.argv.includes('--once');
const STATUS = process.argv.includes('--status');

// Cooldown en memoria + persistido en ledger (sobrevive restarts del loop).
const lastActionAt = new Map();
// Dedup de detecciones: el ledger no debe crecer con el mismo "paquete
// abierto" cada 90s — solo se registra al cambiar de estado o tras 10min.
const DETECT_LOG_MS = 10 * 60 * 1000;
const lastDetectLogged = new Map();
function shouldLogDetect(key) {
  const t = lastDetectLogged.get(key);
  if (t && Date.now() - t < DETECT_LOG_MS) return false;
  lastDetectLogged.set(key, Date.now());
  return true;
}
// Dedup de escalations: una condición persistente (postgres down, sidecar
// stopped) re-escalaba cada 90s → ~2.5k líneas/día de ruido en el ledger.
// Misma target+reason se re-loguea como máximo cada 30min.
const ESCALATE_LOG_MS = 30 * 60 * 1000;
const lastEscalated = new Map();
try {
  if (existsSync(LEDGER_PATH)) {
    for (const line of readFileSync(LEDGER_PATH, 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const e = JSON.parse(line);
        if (e.action !== 'detect' && e.target) lastActionAt.set(e.target, Date.parse(e.at));
        if (e.kind === 'escalated' && e.target) {
          lastEscalated.set(`${e.target}|${e.reason ?? ''}`, Date.parse(e.at));
        }
      } catch { /* skip */ }
    }
  }
} catch { /* ledger nuevo */ }

function ledger(entry) {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  appendFileSync(LEDGER_PATH, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

function pm2(args) {
  const isWin = process.platform === 'win32';
  const res = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `pm2 ${args.join(' ')}`], { encoding: 'utf8', timeout: 30000, windowsHide: true })
    : spawnSync('pm2', args, { encoding: 'utf8', timeout: 30000 });
  return res;
}

function pm2JList() {
  const res = pm2(['jlist']);
  if (res.error || res.status !== 0) return null;
  try { return JSON.parse(res.stdout); } catch { return null; }
}

function httpOk(url, timeoutMs = 3000) {
  return new Promise((resolveOk) => {
    const req = request(url, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      resolveOk(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolveOk(false); });
    req.on('error', () => resolveOk(false));
    req.end();
  });
}

function tcpOk(port, timeoutMs = 1500) {
  return new Promise((resolveOk) => {
    const sock = connect({ port, host: '127.0.0.1', timeout: timeoutMs });
    const done = (ok) => { sock.destroy(); resolveOk(ok); };
    sock.on('connect', () => done(true));
    sock.on('timeout', () => done(false));
    sock.on('error', () => done(false));
  });
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; }
}

function readActiveRoutes() {
  try {
    return JSON.parse(readFileSync(ACTIVE_ROUTES_PATH, 'utf8'))?.active ?? {};
  } catch { return {}; }
}

// URL de health efectiva de un sidecar: si es blue-green live, el activo
// puede ser el slot B (:port+1000) — sondear el activo primero y el otro
// como fallback antes de declarar down.
async function sidecarHealthy(svc) {
  const active = readActiveRoutes()[svc.name];
  const candidates = [];
  if (typeof active === 'string') candidates.push(`${active.replace(/\/+$/, '')}/health`);
  candidates.push(svc.health);
  candidates.push(svc.health.replace(/:(\d+)/, (m, p) => `:${Number(p) + 1000}`));
  for (const url of [...new Set(candidates)]) {
    if (await httpOk(url, 4000)) return true;
  }
  return false;
}

// Match por basename del exe (misma técnica que pm2FindEntry en
// rebuild-sidecar.mjs): el nombre pm2 no es derivable por convención
// (byebut-media-sidecar vs rust-media-sidecar, byebut-sidecar-l1, etc.).
// Cubre <bin>.exe, <bin>-blue.exe y <bin>-green.exe (slots blue-green).
function pm2AppsForSidecar(list, svc) {
  const exe = process.platform === 'win32' ? '.exe' : '';
  const names = new Set([`${svc.bin}${exe}`, `${svc.bin}-blue${exe}`, `${svc.bin}-green${exe}`]);
  return (list ?? []).filter((p) => {
    const execPath = p.pm2_env?.pm_exec_path;
    if (typeof execPath !== 'string') return false;
    return names.has(execPath.split(/[\\/]/).at(-1));
  });
}

function inCooldown(target) {
  const t = lastActionAt.get(target);
  return t && Date.now() - t < COOLDOWN_MS;
}

function markAction(target, action, result, extra = {}) {
  lastActionAt.set(target, Date.now());
  ledger({ kind: 'action', target, action, result, ...extra });
}

function escalate(target, reason, extra = {}) {
  const key = `${target}|${reason}`;
  const t = lastEscalated.get(key);
  if (t && Date.now() - t < ESCALATE_LOG_MS) return;
  lastEscalated.set(key, Date.now());
  ledger({ kind: 'escalated', target, reason, ...extra });
}

function readEnvValue(key) {
  if (process.env[key]) return process.env[key];
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const line = env.split('\n').find((l) => l.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '') : null;
  } catch {
    return null;
  }
}

// Power Governor (:8084 /api/v1/power/status): los servicios 'asleep' NO son
// fallas — es ahorro de RAM/CPU por diseño (wake-on-demand vía ensure_url).
// Sin esta consulta cada sidecar dormido generaba detecciones + escalations
// cada 90s (el ledger llegó a ~2.5k escalations/24h con 5 asleep).
// URL del governor: slot activo blue-green primero (:9084 si está en
// subagent-active.json), fallback :8084 — mismo criterio que
// server/services/powerGovernor.ts + activeSidecar.ts. Antes estaba
// hardcodeado a :8084 (el standby) — funciona igual porque ambos slots
// corren power.rs, pero el activo es la fuente de verdad.
function governorBaseUrl() {
  const active = readActiveRoutes()['rust-autonomous-sidecar'];
  if (typeof active === 'string' && /^https?:\/\//.test(active)) {
    return active.replace(/\/+$/, '');
  }
  return 'http://127.0.0.1:8084';
}

async function powerAsleep() {
  const empty = { pm2: new Set(), ports: new Set(), available: false };
  const key = readEnvValue('SIDECAR_API_KEY');
  if (!key) return empty;
  const res = await new Promise((resolveOk) => {
    const req = request(
      `${governorBaseUrl()}/api/v1/power/status`,
      {
        method: 'GET',
        timeout: 4000,
        headers: {
          'x-sidecar-key': key,
          ...sidecarSignatureHeaders('GET', '/api/v1/power/status', key),
        },
      },
      (r) => {
        let body = '';
        r.on('data', (c) => (body += c));
        r.on('end', () => resolveOk({ status: r.statusCode, body }));
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolveOk({ status: 0 });
    });
    req.on('error', () => resolveOk({ status: 0 }));
    req.end();
  });
  if (res.status !== 200) return empty;
  try {
    const j = JSON.parse(res.body);
    const services = j.services ?? j.items ?? [];
    const asleep = services.filter((s) => s.state === 'asleep');
    return {
      pm2: new Set(asleep.map((s) => s.pm2_app).filter(Boolean)),
      ports: new Set(asleep.map((s) => s.port).filter((p) => typeof p === 'number')),
      available: true,
    };
  } catch {
    return empty;
  }
}

async function sweep() {
  const actions = [];
  const detections = [];
  const list = pm2JList();
  const power = await powerAsleep();
  const pressureMarker = readPressureMarker();

  // ── 1. pm2: errored / zombies ─────────────────────────────────────
  if (list) {
    for (const p of list) {
      const env = p.pm2_env ?? {};
      const name = p.name;
      const isSchedIdle = isHealthyScheduledIdle(p);
      const cronFail = isFailedCronRun(p);
      if (env.status === 'errored' || (env.status === 'online' && !isPidAlive(p.pid))) {
        detections.push({ kind: 'pm2_bad', target: name, status: env.status, zombie: env.status === 'online' });
        if (inCooldown(name)) continue;
        if (cronFail || isCronJob(p)) continue; // los cron se auto-curan
        actions.push({ target: name, run: () => pm2(['restart', name]), why: `pm2 ${env.status}${env.status === 'online' ? ' zombie' : ''}` });
      } else if (env.status === 'stopped' && !isCronJob(p) && !isHealthyScheduledIdle(p) && !isFailedCronRun(p)) {
        if (pressureMarker?.app === name) {
          // RAM Sentinel durmiendo el standby blue-green — intencional,
          // se revive solo al normalizarse la presión.
          detections.push({ kind: 'ram_pressure_asleep', target: name });
          continue;
        }
        if (power.pm2.has(name)) {
          // Power Governor lo durmió por idle — estado válido, no falla.
          // (detections se dedup-solan al loguear; no genera escalation)
          detections.push({ kind: 'power_asleep', target: name });
          continue;
        }
        // 'stopped' no es crash: alguien/algo lo frenó a propósito
        // (dev.mjs down, presión de RAM, perfil). No se auto-levanta —
        // se escala para que un agente decida.
        detections.push({ kind: 'pm2_stopped', target: name });
        escalate(name, 'pm2 stopped (no-cron) — posible stop intencional o RAM; requiere decisión');
      }
    }
  } else {
    escalate('pm2', 'pm2 jlist no disponible — no se puede verificar ni actuar');
  }

  // ── 1b. Flota pm2 muerta del todo → resurrect ─────────────────────
  // Si TODAS las apps persistentes (no-cron, no-scheduler) están
  // stopped/errored — típico post-reboot sin resurrect o tras un flap de
  // puertos que dejó todo en max_restarts — `pm2 resurrect` restaura el
  // dump guardado. Es LA recuperación documentada (session-check la
  // sugiere) y solo dispara con la flota completa caída: un lean mode
  // parcial sigue siendo decisión del humano (queda en escalation).
  if (list) {
    const persistent = list.filter((p) => !isCronJob(p) && !isHealthyScheduledIdle(p));
    const allDown =
      persistent.length > 0 &&
      persistent.every((p) => ['stopped', 'errored'].includes(p.pm2_env?.status));
    const empty = list.length === 0;
    if (allDown || empty) {
      detections.push({ kind: 'pm2_fleet_down', target: 'pm2', apps: persistent.length });
      if (!inCooldown('pm2:fleet')) {
        actions.push({
          target: 'pm2:fleet',
          action: 'pm2_resurrect',
          run: () => pm2(['resurrect']),
          why: empty
            ? 'pm2 jlist vacío con dump.pm2 disponible'
            : `flota caída: ${persistent.length}/${persistent.length} apps stopped/errored`,
        });
      }
    }
  }

  // ── 2. Web: :3100 landing / :3102 api ─────────────────────────────
  const webTargets = [
    { name: 'byebut-landing', port: 3100 },
    { name: 'byebut-api', port: 3102 },
  ];
  for (const w of webTargets) {
    if (await httpOk(`http://127.0.0.1:${w.port}/`, 3000)) continue;
    detections.push({ kind: 'web_down', target: w.name, port: w.port });
    const app = list?.find((p) => p.name === w.name) ?? null;
    if (app && ['online', 'launching'].includes(app.pm2_env?.status)) {
      // pm2 dice online pero el puerto no responde — puede ser boot lento;
      // no tocar, solo log (el anti-flap igual lo protege).
      escalate(w.name, `pm2 online pero :${w.port} no responde — posible boot lento o wedge`);
      continue;
    }
    if (inCooldown(w.name)) continue;
    actions.push({ target: w.name, run: () => pm2(['restart', w.name]), why: `web :${w.port} down` });
  }

  // ── 3. Sidecars: health down ──────────────────────────────────────
  for (const svc of SIDECARS) {
    if (await sidecarHealthy(svc)) continue;
    if (power.ports.has(svc.port)) {
      // Puerto dormido por el Power Governor — no es sidecar_down.
      detections.push({ kind: 'power_asleep', target: svc.name, port: svc.port });
      continue;
    }
    const apps = pm2AppsForSidecar(list, svc);
    const statuses = apps.map((a) => a.pm2_env?.status ?? '?');
    // Grace de boot: tras un restart/deploy el health tarda segundos en
    // responder — escalar ahí era la mitad del ruido del ledger (cada
    // blue-green generaba escalations falsas).
    const bootGrace = apps.some(
      (a) => Date.now() - (a.pm2_env?.pm_uptime ?? 0) < 120_000
    );
    detections.push({ kind: bootGrace ? 'sidecar_booting' : 'sidecar_down', target: svc.name, port: svc.port, pm2: statuses.join('/') || 'no_pm2' });
    if (apps.length === 0) continue; // sin pm2 no hay acción segura
    if (bootGrace) continue;
    if (statuses.some((s) => ['online', 'launching'].includes(s))) {
      escalate(svc.name, `health down pero pm2 online (${statuses.join('/')}) — no se reinicia (boot/carga/RAM)`);
      continue;
    }
    if (apps.every((a) => isCronJob(a) || isHealthyScheduledIdle(a) || isFailedCronRun(a))) continue;
    // Todo stopped/errored: 'errored' = crash → restart; todo 'stopped'
    // = stop intencional probable → escalar, no revivir 5 sidecars bajo
    // presión de RAM sin decisión.
    if (statuses.every((s) => s === 'stopped')) {
      escalate(svc.name, `sidecar down y pm2 stopped (${apps.map((a) => a.name).join(', ')}) — posible stop intencional/RAM`);
      continue;
    }
    if (inCooldown(svc.name)) continue;
    for (const a of apps) {
      actions.push({ target: `${svc.name}:${a.name}`, run: () => pm2(['restart', a.name]), why: `sidecar :${svc.port} down, pm2 ${a.pm2_env?.status}` });
    }
  }

  // ── 4. Datos: postgres/redis (solo detectar+escalar) ──────────────
  const [pg, redis] = await Promise.all([tcpOk(54322), tcpOk(6379)]);
  if (!pg) { detections.push({ kind: 'data_down', target: 'postgres', port: 54322 }); escalate('postgres', ':54322 sin respuesta — no es pm2, requiere Docker'); }
  if (!redis) { detections.push({ kind: 'data_down', target: 'redis', port: 6379 }); escalate('redis', ':6379 sin respuesta — no es pm2, requiere Docker'); }

  // ── 5. Huérfanos ocupando puertos/recursos (orphan-squatters.mjs) ──
  // Incidente 2026-12: un exe DEBUG huérfano ocupaba :8091 con pm2 stopped —
  // health 200 con binario stale y ningún check lo veía. Acá se detecta por
  // netstat→pid→exe y se mata SOLO si es binario de build del repo en puerto
  // de servicio (no-managed). Todo lo demás se escala con dedup.
  const squat = await detectSquatters();
  if (squat.available) {
    if (squat.pm2Available === false) {
      // pm2 jlist falló → inventario managed incompleto → classifySquatters
      // ya forzó killable=false en todo. Se escala una vez por dedup para
      // que quede claro por qué los squatters solo se detectan.
      escalate('orphan-squatters', 'pm2 jlist no disponible — inventario managed incompleto, orphan_kill suspendido');
    }
    for (const s of squat.squatters) {
      const tgt = `orphan:${s.pid}:${s.port}`;
      detections.push({ kind: 'orphan_squatter', target: tgt, squatter: s.kind, exe: s.exe, servicePort: s.servicePort });
      if (s.killable) {
        if (inCooldown(tgt)) continue;
        actions.push({
          target: tgt,
          action: 'orphan_kill',
          run: () => {
            const ok = killProcessTree(s.pid);
            return { status: ok ? 0 : 1, stderr: ok ? '' : 'taskkill falló' };
          },
          why: `huérfano ${s.kind} en :${s.port} (pid ${s.pid}, ${s.exe ?? '?'})`,
        });
      } else {
        // Target de escalación estable (kind:port, no pid): el dedup de
        // 30min era inútil porque cada proceso nuevo = target nuevo =
        // re-escalation aunque fuera el mismo squatter de siempre.
        const escTarget = `orphan:${s.kind}:${s.port}`;
        if (shouldLogDetect(`esc:${escTarget}`)) {
          escalate(escTarget, `squatter ${s.kind} en :${s.port} pid ${s.pid} ${s.exe ?? s.cmdline ?? '?'} — no auto-kill`);
        }
      }
    }
    for (const h of squat.resourceHogs) {
      const tgt = `hog:${h.pid}`;
      // Mismo motivo: dedup por exe (estable entre restarts), no por pid.
      const escTarget = `hog:${h.exe ?? h.pid}`;
      if (shouldLogDetect(`esc:${escTarget}`)) {
        detections.push({ kind: 'resource_hog', target: tgt, exe: h.exe, rssMB: Math.round(h.rssBytes / 1048576) });
        escalate(escTarget, `resource hog ${Math.round(h.rssBytes / 1048576)}MB pid ${h.pid} ${h.exe} — detección solamente`);
      }
    }
  } else if (squat.note && shouldLogDetect('esc:orphan-squatters')) {
    escalate('orphan-squatters', `detección no disponible: ${squat.note}`);
  }

  // ── 6. RAM Sentinel: presión de memoria → sleep/wake standby BG ────
  // Histéresis: sleep si libre < CRIT, wake si libre >= OK. El marcador
  // persiste entre restarts del loop (se lee de disco, no de memoria).
  if (!RAM_SENTINEL_DISABLED) {
    const freePct = (os.freemem() / os.totalmem()) * 100;
    if (pressureMarker?.app) {
      const markerApp = list?.find((p) => p.name === pressureMarker.app) ?? null;
      const markerOnline = markerApp && ['online', 'launching'].includes(markerApp.pm2_env?.status);
      if (markerOnline) {
        // Marcador stale (alguien levantó el standby a mano): limpiar y
        // seguir — si la presión sigue crítica, la próxima pasada decide.
        try { rmSync(PRESSURE_MARKER_PATH); } catch { /* ya borrado */ }
        detections.push({ kind: 'ram_pressure_marker_stale', target: pressureMarker.app });
      } else if (freePct >= RAM_OK_FREE_PCT) {
        const app = pressureMarker.app;
        detections.push({ kind: 'ram_pressure_recover', target: app, freePct: Math.round(freePct) });
        if (!inCooldown(`ram:wake:${app}`)) {
          actions.push({
            target: `ram:wake:${app}`,
            action: 'pm2_start',
            run: () => {
              const res = pm2(['start', app]);
              if (res.status === 0) {
                try { rmSync(PRESSURE_MARKER_PATH); } catch { /* ya borrado */ }
              }
              return { status: res.status ?? 1, stderr: (res.stderr || '').slice(-200) };
            },
            why: `RAM normalizada (${freePct.toFixed(1)}% free >= ${RAM_OK_FREE_PCT}%) — revive standby ${app}`,
          });
        }
      }
    } else if (freePct < RAM_CRIT_FREE_PCT) {
      const slot = standbySlot();
      const appEntry = list?.find((p) => p.name === slot.app) ?? null;
      const appOnline = appEntry && ['online', 'launching'].includes(appEntry.pm2_env?.status);
      if (appOnline) {
        detections.push({ kind: 'ram_pressure', target: slot.app, freePct: Math.round(freePct), port: slot.port });
        if (!inCooldown(`ram:sleep:${slot.app}`)) {
          const freeSnapshot = freePct.toFixed(1);
          actions.push({
            target: `ram:sleep:${slot.app}`,
            action: 'pm2_stop',
            run: () => {
              const res = pm2(['stop', slot.app]);
              if (res.status === 0) {
                writeFileSync(
                  PRESSURE_MARKER_PATH,
                  JSON.stringify({
                    app: slot.app,
                    port: slot.port,
                    at: new Date().toISOString(),
                    reason: `RAM ${freeSnapshot}% free < ${RAM_CRIT_FREE_PCT}%`,
                  })
                );
              }
              return { status: res.status ?? 1, stderr: (res.stderr || '').slice(-200) };
            },
            why: `RAM crítica (${freePct.toFixed(1)}% free < ${RAM_CRIT_FREE_PCT}%) — duerme standby blue-green ${slot.app} :${slot.port}`,
          });
        }
      }
    }
  }

  // ── Ejecutar acciones (máx MAX_ACTIONS por tick) ──────────────────
  const ran = actions.slice(0, MAX_ACTIONS);
  for (const a of ran) {
    ledger({ kind: 'detect', target: a.target, why: a.why });
    const res = a.run();
    const ok = res.status === 0;
    markAction(a.target, a.action ?? 'pm2_restart', ok ? 'issued' : 'failed', { why: a.why, stderr: (res.stderr || '').slice(-200) });
    console.log(`[auto-remediate] ${a.target}: ${a.why} → ${a.action ?? 'pm2 restart'} ${ok ? 'emitido' : 'FALLÓ'}`);
  }
  if (actions.length > ran.length) {
    for (const a of actions.slice(MAX_ACTIONS)) escalate(a.target, `detectado pero over MAX_ACTIONS=${MAX_ACTIONS} este tick`);
  }
  for (const d of detections) {
    if (d.kind === 'escalated') continue;
    if (shouldLogDetect(`${d.kind}:${d.target}`)) ledger({ kind: 'detect', ...d });
  }

  return { detections: detections.length, actions: ran.length, escalations: actions.length - ran.length };
}

// ── status: resumen del ledger ────────────────────────────────────────
function printStatus() {
  if (!existsSync(LEDGER_PATH)) { console.log('sin ledger todavía — el loop no corrió'); return; }
  const cutoff = Date.now() - 24 * 3_600_000;
  const stats = { actions: 0, escalated: 0, resolved: 0, byTarget: {} };
  for (const line of readFileSync(LEDGER_PATH, 'utf8').split('\n')) {
    if (!line) continue;
    try {
      const e = JSON.parse(line);
      if (Date.parse(e.at) < cutoff) continue;
      const t = (stats.byTarget[e.target] ??= { actions: 0, escalated: 0 });
      if (e.kind === 'action') { stats.actions++; t.actions++; }
      if (e.kind === 'escalated') { stats.escalated++; t.escalated++; }
    } catch { /* skip */ }
  }
  console.log('=== auto-remediate — últimas 24h ===');
  console.log(`acciones: ${stats.actions} · escalations: ${stats.escalated}`);
  for (const [target, s] of Object.entries(stats.byTarget)) {
    console.log(`  ${target}: ${s.actions} acciones, ${s.escalated} escalations`);
  }
  console.log(`ledger: ${LEDGER_PATH}`);
}

// ── main ──────────────────────────────────────────────────────────────
if (STATUS) {
  printStatus();
  process.exit(0);
}
if (DISABLED) {
  console.log('[auto-remediate] BYEBUT_AUTO_REMEDIATE=off — loop deshabilitado');
  process.exit(0);
}

if (ONCE) {
  const r = await sweep();
  console.log(`[auto-remediate] sweep: ${r.detections} detections, ${r.actions} actions, ${r.escalations} deferred`);
  process.exit(0);
}

console.log(`[auto-remediate] loop cada ${INTERVAL_SECS}s — ledger: ${LEDGER_PATH}`);
// Sweep inicial inmediato + intervalo.
await sweep();
// Circuit breaker: N fallos consecutivos de sweep() → detener el loop.
// Sin esto, una dependencia rota (DB, pm2, sidecar) genera un setInterval
// que spamea errores para siempre consumiendo recursos.
const MAX_CONSECUTIVE_FAILURES = Number(process.env.BYEBUT_AUTO_REMEDIATE_MAX_FAILURES || 10);
let consecutiveFailures = 0;
const sweepTimer = setInterval(() => {
  sweep()
    .then(() => {
      consecutiveFailures = 0;
    })
    .catch((e) => {
      consecutiveFailures += 1;
      console.error(
        `[auto-remediate] sweep error (${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES}):`,
        e.message
      );
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        clearInterval(sweepTimer);
        console.error(
          `[auto-remediate] ${MAX_CONSECUTIVE_FAILURES} fallos consecutivos — loop detenido. ` +
            `Revisar ledger/dependencias y relanzar el proceso.`
        );
      }
    });
}, INTERVAL_SECS * 1000);
