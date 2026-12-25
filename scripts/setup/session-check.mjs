#!/usr/bin/env node
/**
 * session-check.mjs — Preflight de sesión para iteración en ByeBut.
 *
 * Un solo comando que responde "¿puedo iterar ya o falta infra?":
 *   - pm2: procesos online/errored/stopped
 *   - sidecars Rust: /health en vivo (slot autónomo blue-green activo incluido)
 *   - stack web: landing (Next.js) + API (Express) en puertos prod/dev
 *   - datos: Postgres local :54322 y Redis :6379
 *   - estado: último veredicto Compass + squareness Escuadra + antigüedad
 *
 * Uso:
 *   node scripts/setup/session-check.mjs          # reporte humano
 *   node scripts/setup/session-check.mjs --json   # salida JSON
 *   node scripts/setup/session-check.mjs --quick  # solo infra (sin Compass/Escuadra)
 *   node scripts/setup/session-check.mjs --post   # POST estricto: drift del manifiesto
 *                                                  # placa-madre también es crítico
 *
 * POST formal: además de los checks de infra, valida .harness/placa-madre/manifest.json
 * contra SIDECARS de dev.mjs (cobertura, puertos, slots fantasma) y emite forecast
 * de componentes en riesgo (latencia alta / restarts acumulados). Mapa completo:
 * docs/PLACAMADRE.md.
 *
 * Exit code: 0 si lo esencial está sano, 1 si hay críticos caídos.
 * No levanta nada — solo diagnostica. Para levantar: dev.mjs up / pm2 resurrect.
 */

import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './dev.mjs';
import { isHealthyScheduledIdle, isFailedCronRun } from './pm2-health.mjs';
import { detectSquatters } from './orphan-squatters.mjs';
import { sidecarSignatureHeaders } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JSON_OUT = process.argv.includes('--json');
const QUICK = process.argv.includes('--quick');
const POST_STRICT = process.argv.includes('--post');
const MANIFEST_PATH = join(ROOT, '.harness', 'placa-madre', 'manifest.json');

// ---------- helpers ----------

function httpOk(url, timeoutMs = 2000) {
  return new Promise((resolveOk) => {
    const req = request(url, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      resolveOk(res.statusCode === 200);
    });
    req.on('timeout', () => {
      req.destroy();
      resolveOk(false);
    });
    req.on('error', () => resolveOk(false));
    req.end();
  });
}

function httpStatus(url, timeoutMs = 2000) {
  return new Promise((resolveStatus) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveStatus(result);
    };
    const req = request(url, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      finish({ statusCode: res.statusCode ?? null });
    });
    req.on('timeout', () => {
      req.destroy();
      finish({ error: 'timeout' });
    });
    req.on('error', (error) => finish({ error: error.code || 'request_failed' }));
    req.end();
  });
}

async function httpProbe(url, timeoutMs = 2000) {
  const started = Date.now();
  const healthy = await httpOk(url, timeoutMs);
  return { healthy, latencyMs: Date.now() - started };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

function tcpOk(port, host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise((resolveOk) => {
    import('node:net').then(({ connect }) => {
      const sock = connect({ port, host, timeout: timeoutMs });
      const done = (ok) => {
        sock.destroy();
        resolveOk(ok);
      };
      sock.on('connect', () => done(true));
      sock.on('timeout', () => done(false));
      sock.on('error', () => done(false));
    });
  });
}

// Redis: TCP connect no alcanza — un port-forward wedged acepta la conexión
// y después resetea los comandos (ECONNRESET), que es la falla que este
// check reportaba como "redis:up" (falso positivo 2026-12-10). Hay que
// hablar RESP: cualquier reply (+PONG, -NOAUTH, -ERR) prueba que el server
// procesa comandos; timeout o close sin reply = caído.
function redisPing(port = 6379, host = '127.0.0.1', timeoutMs = 2000) {
  return new Promise((resolveOk) => {
    import('node:net').then(({ connect }) => {
      const sock = connect({ port, host, timeout: timeoutMs });
      let buf = '';
      const done = (ok, detail) => {
        sock.destroy();
        resolveOk({ ok, detail });
      };
      sock.on('connect', () => sock.write('*1\r\n$4\r\nPING\r\n'));
      sock.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        if (buf.startsWith('+') || buf.startsWith('-')) {
          done(true, buf.split('\r\n')[0]);
        }
      });
      sock.on('timeout', () => done(false, 'timeout'));
      sock.on('error', (e) => done(false, e && e.code ? e.code : 'error'));
      sock.on('close', () => done(false, 'closed_without_reply'));
    });
  });
}

// ---------- checks ----------

async function checkPm2() {
  // En Windows pm2 es un .cmd: hay que pasar por cmd.exe (spawnSync no
  // ejecuta batch files directo y `shell:true` dispara DEP0190).
  const isWin = process.platform === 'win32';
  const res = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pm2 jlist'], { encoding: 'utf8', timeout: 15000, windowsHide: true })
    : spawnSync('pm2', ['jlist'], { encoding: 'utf8', timeout: 15000 });
  if (res.error || res.status !== 0) {
    return { available: false, note: 'pm2 no disponible en PATH' };
  }
  try {
    const list = JSON.parse(res.stdout);
    const byStatus = {};
    for (const p of list) byStatus[p.pm2_env?.status ?? 'unknown'] = (byStatus[p.pm2_env?.status ?? 'unknown'] ?? 0) + 1;
    const scheduledIdle = list.filter(isHealthyScheduledIdle).map((p) => p.name);
    // Cron jobs con última corrida fallida: warn (self-heal en el próximo
    // tick), NO cuentan como caídos. El resto stopped/errored sí es bad.
    const cronFailed = list.filter(isFailedCronRun).map((p) => `${p.name}(exit:${p.pm2_env.exit_code})`);
    const bad = list
      .filter(
        (p) =>
          !['online', 'launching'].includes(p.pm2_env?.status) &&
          !isHealthyScheduledIdle(p) &&
          !isFailedCronRun(p)
      )
      .map((p) => p.name);
    const zombies = list
      .filter((p) => p.pm2_env?.status === 'online' && !isPidAlive(p.pid))
      .map((p) => {
        const execPath = p.pm2_env?.pm_exec_path;
        const missingBin = typeof execPath === 'string' && execPath.endsWith('.exe') && !existsSync(execPath);
        return missingBin ? `${p.name}(missing_bin)` : `${p.name}(dead_pid:${p.pid ?? 'none'})`;
      });
    const unstable = list
      .filter((p) => (p.pm2_env?.restart_time ?? 0) >= 20)
      .map((p) => `${p.name}:${p.pm2_env.restart_time}restarts`);
    return { available: true, total: list.length, byStatus, scheduledIdle, cronFailed, bad, zombies, unstable };
  } catch {
    return { available: false, note: 'pm2 jlist devolvió JSON inválido' };
  }
}

async function checkSidecars() {
  const autonomousTarget = resolveAutonomousSidecarTarget();
  return Promise.all(
    SIDECARS.map(async (svc) => {
      const target = svc.name === 'rust-autonomous-sidecar'
        ? {
            ...svc,
            health: new URL('/health', autonomousTarget.baseUrl).toString(),
            port: autonomousTarget.port,
          }
        : svc;
      let { healthy, latencyMs } = await httpProbe(target.health, 4000);
      // Un retry absorbe falsos negativos por carga transitoria (builds,
      // CPU/RAM al límite): un /health que responde en ms no debería
      // tumbar el preflight entero por un timeout marginal.
      if (!healthy) {
        await new Promise((r) => setTimeout(r, 400));
        ({ healthy, latencyMs } = await httpProbe(target.health, 4000));
      }
      // El forecast (atRisk) usa latencia de LIVENESS (/live), no de
      // /health: /health es readiness profundo (deps: Postgres, media
      // sidecar, HTTP entre sidecars) y bajo carga (RAM ~95%) toda la
      // flota tarda >800ms → el umbral gritaba "9 sidecars por caer" con
      // liveness real de 1-22ms (falso positivo sistémico 2026-12-16,
      // medido con speed:bench). /live no toca dependencias. Si el
      // sidecar no expone /live, se cae a la latencia de /health.
      let liveMs = null;
      try {
        const liveUrl = new URL(target.health);
        liveUrl.pathname = '/live';
        const liveProbe = await httpProbe(liveUrl.toString(), 2000);
        if (liveProbe.healthy) liveMs = liveProbe.latencyMs;
      } catch {
        /* URL rara o sin /live → fallback a /health */
      }
      return {
        name: target.name,
        port: target.port,
        healthy,
        latencyMs: liveMs ?? latencyMs,
        healthLatencyMs: latencyMs,
        ...(target.name === 'rust-autonomous-sidecar'
          ? {
              targetSource: autonomousTarget.source,
              ...(autonomousTarget.warning ? { targetWarning: autonomousTarget.warning } : {}),
            }
          : {}),
      };
    })
  );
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

function resolveAutonomousSidecarTarget() {
  let warning;
  const resolvedTarget = (rawUrl, source, targetWarning) => {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:') {
      throw new Error(`protocolo no soportado: ${url.protocol}`);
    }
    return {
      baseUrl: url.origin,
      port: Number(url.port) || 80,
      source,
      ...(targetWarning ? { warning: targetWarning } : {}),
    };
  };
  const activePath = join(ROOT, '.local-runtime', 'subagent-active.json');
  try {
    const activeRoutes = JSON.parse(readFileSync(activePath, 'utf8'));
    const activeUrl = activeRoutes?.active?.['rust-autonomous-sidecar'];
    if (typeof activeUrl === 'string' && activeUrl.trim()) {
      return resolvedTarget(activeUrl.trim(), 'active-slot');
    }
    warning = 'slot autónomo ausente en subagent-active.json';
  } catch (error) {
    if (existsSync(activePath)) {
      warning = `no se pudo leer subagent-active.json: ${error.message}`;
    }
  }

  const envUrl = readEnvValue('RUST_AUTONOMOUS_SIDECAR_URL');
  if (envUrl) {
    try {
      return resolvedTarget(envUrl, 'environment', warning);
    } catch (error) {
      warning = `RUST_AUTONOMOUS_SIDECAR_URL inválida: ${error.message}`;
    }
  }

  const fallback = SIDECARS.find((svc) => svc.name === 'rust-autonomous-sidecar');
  if (!fallback) throw new Error('rust-autonomous-sidecar no está declarado en SIDECARS');
  return resolvedTarget(fallback.health, 'dev.mjs-fallback', warning);
}

// Power Monitor (ex-Power Governor) del slot autónomo activo: los servicios dormibles
// reportan state='asleep' — NO son caída, es ahorro de RAM/CPU por diseño
// (wake-on-demand vía ensure_url, ~1ms en caliente). Sin esta consulta el
// check reportaba "9 sidecars down" cuando en realidad el governor tenía
// 5 dormidos y los probes fallaban por carga (falso crítico 2026-12-13).
async function checkPower() {
  const target = resolveAutonomousSidecarTarget();
  const key = readEnvValue('SIDECAR_API_KEY');
  if (!key) {
    return {
      available: false,
      note: 'sin SIDECAR_API_KEY para consultar power status',
      targetPort: target.port,
      targetSource: target.source,
      ...(target.warning ? { targetWarning: target.warning } : {}),
    };
  }
  const started = Date.now();
  const res = await new Promise((resolveOk) => {
    const req = request(
      new URL('/api/v1/power/status', target.baseUrl),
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
  if (res.status !== 200) {
    return {
      available: false,
      note: `power status HTTP ${res.status || 'sin respuesta'}`,
      targetPort: target.port,
      targetSource: target.source,
      ...(target.warning ? { targetWarning: target.warning } : {}),
    };
  }
  try {
    const j = JSON.parse(res.body);
    const services = j.services ?? j.items ?? [];
    const asleep = services
      .filter((s) => s.state === 'asleep')
      .map((s) => ({ service: s.service ?? null, port: s.port ?? null, pm2: s.pm2_app ?? null }));
    return {
      available: true,
      mode: j.mode ?? null,
      latencyMs: Date.now() - started,
      asleep,
      targetPort: target.port,
      targetSource: target.source,
      ...(target.warning ? { targetWarning: target.warning } : {}),
    };
  } catch {
    return {
      available: false,
      note: 'power status devolvió JSON inválido',
      targetPort: target.port,
      targetSource: target.source,
      ...(target.warning ? { targetWarning: target.warning } : {}),
    };
  }
}

async function checkWeb() {
  // Canónico: Next.js :3100, Express :3102 (pm2 y dev comparten puertos).
  const candidates = [
    { name: 'landing-next', urls: ['http://127.0.0.1:3100'] },
    { name: 'express-api', urls: ['http://127.0.0.1:3102'] },
  ];
  const out = [];
  for (const c of candidates) {
    let up = null;
    let lastProbe = {};
    for (const url of c.urls) {
      lastProbe = await httpStatus(`${url}/`);
      if (lastProbe.statusCode === 200) {
        up = url;
        break;
      }
    }
    // Mismo patrón que sidecars: un retry absorbe falsos negativos por
    // saturación transitoria del host (CPU/RAM al límite → timeout de 2s
    // con proceso sano, caso real 2026-12-21). Solo reintenta si el error
    // fue timeout — un connection refused no mejora esperando.
    if (!up && lastProbe.error === 'timeout') {
      await new Promise((r) => setTimeout(r, 400));
      for (const url of c.urls) {
        lastProbe = await httpStatus(`${url}/`);
        if (lastProbe.statusCode === 200) {
          up = url;
          lastProbe.retried = true;
          break;
        }
      }
    }
    out.push({
      name: c.name,
      url: up,
      statusCode: lastProbe.statusCode ?? null,
      error: lastProbe.error ?? null,
      ...(lastProbe.retried ? { retried: true } : {}),
    });
  }
  return out;
}

async function checkData() {
  const [pg, redisRes] = await Promise.all([tcpOk(54322), redisPing(6379)]);
  return { postgres: pg, redis: redisRes.ok, redisDetail: redisRes.detail };
}

// SCRIBE daemon (:8790) — escritor único del observer. No es crítico:
// si está down los hooks caen a capture.mjs (mismo ingest local).
async function checkScribe() {
  return httpOk('http://127.0.0.1:8790/health');
}

// Auto-remediation (auto-remediate.mjs): acciones y escalations de las
// últimas 24h según .local-runtime/remediation-ledger.jsonl.
function checkRemediation() {
  const p = join(ROOT, '.local-runtime', 'remediation-ledger.jsonl');
  try {
    const cutoff = Date.now() - 24 * 3_600_000;
    let actions = 0;
    let escalated = 0;
    const pending = new Set();
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const e = JSON.parse(line);
        if (Date.parse(e.at) < cutoff) continue;
        if (e.kind === 'action') actions++;
        if (e.kind === 'escalated') { escalated++; pending.add(e.target); }
      } catch { /* skip */ }
    }
    return { actions24h: actions, escalated24h: escalated, pending: [...pending] };
  } catch {
    return { actions24h: 0, escalated24h: 0, pending: [] };
  }
}

// Wiring gate (ratchet de deuda de conexiones) — warn, no crítico.
// Compara reports/wiring-contract-latest.json contra baseline.json;
// falla si la deuda sube. Refrescar contrato: node scripts/wiring-contract/build-contract.mjs
function checkWiringGate() {
  const contractPath = join(ROOT, 'reports', 'wiring-contract-latest.json');
  if (!existsSync(contractPath)) return { available: false, note: 'sin reports/wiring-contract-latest.json (correr build-contract.mjs)' };
  const ageMin = fileAgeMin(contractPath);
  const gate = join(ROOT, 'scripts', 'wiring-contract', 'gate.mjs');
  // spawnSync('node', [gate]) directo en todas las plataformas: el wrapper
  // cmd.exe /c "node \"...\"" en Windows metía las comillas en el path
  // (Cannot find module '...\"gate.mjs\"') → el gate NUNCA corría y
  // session:check reportaba "DEUDA EMPEORÓ" siempre (falso negativo 2026-12-08).
  const res = spawnSync('node', [gate], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (res.error) return { available: false, note: `gate no corrió: ${res.error.message}` };
  const ok = res.status === 0;
  const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  const tail = out.split('\n').filter(Boolean).slice(-3).join(' | ');
  return { available: true, ok, contractAgeMin: ageMin, summary: tail };
}

// Claims ledger (.harness/claims-ledger.json): promesas públicas vs evidencia.
// Warn, no crítico — un FAIL puede deberse a stack web caído (ya reportado
// como crítico aparte); el gate duro corre en el deploy orchestrator.
// Resultado fresco: verify-claims persiste .local-runtime/claims-latest.json.
function checkClaims() {
  const script = join(ROOT, 'scripts', 'claims', 'verify-claims.mjs');
  if (!existsSync(script)) return { available: false, note: 'sin scripts/claims/verify-claims.mjs' };
  const res = spawnSync(process.execPath, [script, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 90000,
    windowsHide: true,
  });
  if (res.error) return { available: false, note: `claims:verify no corrió: ${res.error.message}` };
  try {
    const j = JSON.parse(res.stdout);
    return { available: true, ok: (j.counts?.FAIL ?? 0) === 0, counts: j.counts, fails: j.fails ?? [], warns: j.warns ?? [] };
  } catch {
    return { available: false, note: 'claims:verify devolvió JSON inválido' };
  }
}

// Legal gate (.harness/legal-gate.json): cobertura regulatoria por vertical.
// Warn — los pending son deuda conocida, no bloquean iteración.
function checkLegal() {
  const script = join(ROOT, 'scripts', 'legal', 'legal-check.mjs');
  if (!existsSync(script)) return { available: false, note: 'sin scripts/legal/legal-check.mjs' };
  const res = spawnSync(process.execPath, [script, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
  });
  if (res.error) return { available: false, note: `legal:check no corrió: ${res.error.message}` };
  try {
    const j = JSON.parse(res.stdout);
    const counts = j.counts ?? {};
    return {
      available: true,
      ok: true,
      counts,
      blockers: (j.rows ?? []).filter((r) => r.verdict === 'pending' || r.verdict === 'missing').map((r) => r.id),
    };
  } catch {
    return { available: false, note: 'legal:check devolvió JSON inválido' };
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function fileAgeMin(path) {
  try {
    return Math.round((Date.now() - statSync(path).mtimeMs) / 60000);
  } catch {
    return null;
  }
}

// Alertas de la Escuadra (alerts.jsonl): criticals emitidos en las últimas 24h.
function recentCriticalAlerts() {
  const p = join(ROOT, '.agents', 'data', 'square', 'alerts.jsonl');
  try {
    const cutoff = Date.now() - 24 * 3_600_000;
    let n = 0;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const a = JSON.parse(line);
        if (a.severity === 'critical' && Date.parse(a.at) >= cutoff) n++;
      } catch {
        /* línea corrupta — skip */
      }
    }
    return n;
  } catch {
    return 0;
  }
}

// POST de la placa madre: cruza el manifiesto (.harness/placa-madre/manifest.json)
// contra SIDECARS vivo de dev.mjs. Detecta:
//   - undocumented: slot corriendo sin entrada en el manifiesto (placa sin documentar)
//   - phantom: slot del manifiesto que dev.mjs no gestiona (documentado pero no existe)
//   - portDrift: puerto declarado distinto al real
//   - atRisk (forecast): leading indicators de caída — latencia de LIVENESS
//     (/live) > 800ms o restarts >= 20. El /health profundo no cuenta: bajo
//     carga todos los sidecars lo tienen lento sin estar por caer.
// En modo --post, cualquier drift es crítico (el POST falla si la placa no coincide
// con su documentación). Sin --post es warn: no bloquea iteración.
// Docs vs disco: verifica que AGENTS.md y docs/MANUALES/* no mientan
// (paths citados, env vars, npm scripts, secciones GENERATED sin drift).
// Warn, no crítico — la documentación no bloquea iteración pero sí se reporta.
function checkDocs() {
  const script = join(ROOT, 'scripts', 'docs', 'verify-docs.mjs');
  if (!existsSync(script)) return { available: false, note: 'sin scripts/docs/verify-docs.mjs' };
  try {
    const out = execFileSync(process.execPath, [script], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const summary = out.trim().split('\n').pop() ?? '';
    return { available: true, ok: true, summary };
  } catch (e) {
    const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim();
    const summary = out.split('\n').filter((l) => /ERROR|docs:verify/.test(l)).slice(-5).join(' | ');
    return { available: true, ok: false, summary: summary || String(e.message) };
  }
}

function checkMotherboard(sidecars, pm2) {
  const manifest = readJson(MANIFEST_PATH);
  if (!manifest) {
    return { available: false, note: 'sin .harness/placa-madre/manifest.json' };
  }
  const problems = [];
  if (!Array.isArray(manifest.slots)) problems.push('manifest sin slots[]');
  const slots = Array.isArray(manifest.slots) ? manifest.slots : [];
  const byName = new Map(slots.map((s) => [s.name, s]));
  const svcNames = new Set(SIDECARS.map((s) => s.name));

  const undocumented = SIDECARS.filter((s) => !byName.has(s.name)).map((s) => s.name);
  const phantom = slots
    .filter((s) => s.managed_by === 'dev.mjs' && !svcNames.has(s.name))
    .map((s) => s.name);
  const portDrift = [];
  for (const svc of SIDECARS) {
    const slot = byName.get(svc.name);
    if (slot && typeof slot.port === 'number' && slot.port !== svc.port) {
      portDrift.push(`${svc.name}: manifiesto:${slot.port} vs dev.mjs:${svc.port}`);
    }
  }

  const atRisk = [];
  for (const s of sidecars) {
    if (s.healthy && s.latencyMs > 800) atRisk.push(`${s.name}(${s.latencyMs}ms)`);
  }
  if (Array.isArray(pm2?.unstable)) atRisk.push(...pm2.unstable);

  const driftCount = undocumented.length + phantom.length + portDrift.length + problems.length;
  return {
    available: true,
    slots: slots.length,
    onboard: Array.isArray(manifest.onboard) ? manifest.onboard.length : 0,
    undocumented,
    phantom,
    portDrift,
    problems,
    driftCount,
    atRisk,
  };
}

function checkCompassSquare() {
  const compassPath = join(ROOT, '.agents', 'data', 'compass', 'state-latest.json');
  const squarePath = join(ROOT, '.agents', 'data', 'square', 'state-latest.json');
  const compass = readJson(compassPath);
  const square = readJson(squarePath);
  // Compass: fields[] con {id,score,status}; el más débil define el campo a mirar.
  const weakest = Array.isArray(compass?.fields)
    ? compass.fields.reduce((min, f) => (!min || (f.score ?? 101) < (min.score ?? 101) ? f : min), null)
    : null;
  return {
    compass: compass
      ? {
          mode: compass.mode ?? null,
          weakestField: weakest ? `${weakest.id}:${weakest.score}/${weakest.status}` : null,
          ageMin: fileAgeMin(compassPath),
        }
      : { missing: true },
    square: square
      ? {
          squareness: square.squareness ?? null,
          status: square.status ?? null,
          findings:
            typeof square.findings_total === 'number'
              ? square.findings_total
              : square.findings_total
                ? `${square.findings_total.critical ?? 0}crit/${square.findings_total.warning ?? 0}warn/${square.findings_total.info ?? 0}info`
                : null,
          ageMin: fileAgeMin(squarePath),
          alerts24h: recentCriticalAlerts(),
        }
      : { missing: true },
  };
}

// ---------- main ----------

const started = Date.now();
const [pm2, sidecars, web, data, scribe, squat, power] = await Promise.all([
  checkPm2(),
  checkSidecars(),
  checkWeb(),
  checkData(),
  checkScribe(),
  detectSquatters(),
  checkPower(),
]);
const cs = QUICK ? null : checkCompassSquare();
const wiring = checkWiringGate();
const docs = checkDocs();
const claims = QUICK ? { available: false, note: 'skip (--quick)' } : checkClaims();
const legal = QUICK ? { available: false, note: 'skip (--quick)' } : checkLegal();
const remediation = checkRemediation();
const mb = checkMotherboard(sidecars, pm2);

// Reclasificación Power Monitor: un servicio 'asleep' no es "down" —
// está detenido por diseño (ahorro de RAM) y despierta on-demand. Solo se
// reclasifica si el governor lo reporta dormido; si el status no está
// disponible se mantiene el comportamiento conservador (unhealthy = down).
const asleepPorts = new Set((power.asleep ?? []).map((s) => s.port));
const asleepPm2 = new Set((power.asleep ?? []).map((s) => s.pm2).filter(Boolean));
for (const s of sidecars) {
  if (!s.healthy && asleepPorts.has(s.port)) s.asleep = true;
}
const sidecarsAsleep = sidecars.filter((s) => s.asleep);
const sidecarsDown = sidecars.filter((s) => !s.healthy && !s.asleep);
const webDown = web.filter((w) => !w.url);
const critical = [];
const pm2BadReal = pm2.available ? (pm2.bad ?? []).filter((n) => !asleepPm2.has(n)) : [];
if (pm2BadReal.length) critical.push(`pm2 con procesos caídos: ${pm2BadReal.join(', ')}`);
if (pm2.available && pm2.zombies?.length) critical.push(`pm2 zombies (online sin PID vivo / binario faltante): ${pm2.zombies.join(', ')}`);
if (sidecarsDown.length) critical.push(`sidecars down: ${sidecarsDown.map((s) => s.name).join(', ')}`);
if (!data.postgres) critical.push('Postgres local :54322 down (Docker?)');
if (!data.redis) critical.push('Redis :6379 down');
// Wiring gate como INVARIANTE (FRENTE 1): la deuda de conexiones solo puede
// bajar y frontend_calls_missing_backend debe ser 0. Si el gate no puede
// correr (sin contrato) es crítico blando — warn, no bloquea iteración.
if (wiring.available && !wiring.ok) critical.push('wiring-gate: deuda de conexiones empeoró (gate.mjs FAIL) — correr build-contract.mjs y revisar');
// POST estricto (--post): la placa debe coincidir con su manifiesto.
// Sin el flag el drift es warn — el POST informa pero no bloquea iteración.
if (POST_STRICT && mb.available && mb.driftCount > 0) {
  const bits = [];
  if (mb.undocumented?.length) bits.push(`sin documentar: ${mb.undocumented.join(', ')}`);
  if (mb.phantom?.length) bits.push(`fantasma: ${mb.phantom.join(', ')}`);
  if (mb.portDrift?.length) bits.push(`puertos: ${mb.portDrift.join(', ')}`);
  if (mb.problems?.length) bits.push(...mb.problems);
  critical.push(`placa-madre POST FAIL: ${bits.join(' · ')}`);
}
if (!mb.available && POST_STRICT) critical.push(`placa-madre POST FAIL: ${mb.note}`);

// Huérfanos en puertos de servicio: el caso del exe DEBUG en :8091 — health
// 200 con binario stale y pm2 stopped pasaba inadvertido. Cualquier squatter
// (killable o no) en puerto de SIDECARS es crítico: el slot no es canónico.
const serviceSquatters = squat.available ? squat.squatters.filter((s) => s.servicePort) : [];
for (const s of serviceSquatters) {
  critical.push(`huérfano en puerto de servicio: :${s.port} pid ${s.pid} (${s.exe ?? s.kind}) — binario no-canónico ocupando slot`);
}

const autonomousSlot = sidecars.find((s) => s.name === 'rust-autonomous-sidecar');
const report = {
  ok: critical.length === 0,
  durationMs: Date.now() - started,
  pm2,
  sidecars: {
    up: sidecars.length - sidecarsDown.length - sidecarsAsleep.length,
    asleep: sidecarsAsleep.map((s) => s.name),
    total: sidecars.length,
    down: sidecarsDown.map((s) => s.name),
    autonomousSlot: autonomousSlot
      ? {
          healthy: autonomousSlot.healthy,
          port: autonomousSlot.port,
          targetSource: autonomousSlot.targetSource,
          ...(autonomousSlot.targetWarning ? { targetWarning: autonomousSlot.targetWarning } : {}),
        }
      : null,
  },
  power,
  web,
  data,
  scribe,
  compassSquare: cs,
  wiring,
  docs,
  remediation,
  motherboard: mb,
  claims,
  legal,
  squatters: {
    available: squat.available,
    note: squat.note ?? null,
    count: squat.squatters?.length ?? 0,
    resourceHogs: squat.resourceHogs?.length ?? 0,
    detail: squat.squatters ?? [],
  },
  critical,
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('=== ByeBut session-check ===\n');

  if (pm2.available) {
    const st = Object.entries(pm2.byStatus).map(([k, v]) => `${k}:${v}`).join(' ');
    console.log(`pm2          ${pm2.total} procesos (${st})`);
    if (pm2.scheduledIdle?.length) console.log(`  ℹ schedulers esperando cron: ${pm2.scheduledIdle.join(', ')}`);
    if (pm2.cronFailed?.length) console.log(`  ⚠ cron última corrida fallida (self-heal próximo tick): ${pm2.cronFailed.join(', ')}`);
    if (pm2BadReal.length) console.log(`  ⚠ caídos: ${pm2BadReal.join(', ')}`);
    const pm2Asleep = (pm2.bad ?? []).filter((n) => asleepPm2.has(n));
    if (pm2Asleep.length) console.log(`  💤 asleep (power monitor): ${pm2Asleep.join(', ')}`);
    if (pm2.zombies?.length) console.log(`  ⚠ zombies: ${pm2.zombies.join(', ')}`);
    if (pm2.unstable?.length) console.log(`  ⚠ reinicios altos: ${pm2.unstable.join(', ')}`);
  } else {
    console.log(`pm2          ${pm2.note}`);
  }

  const sidecarsAwake = sidecars.filter((s) => s.healthy).length;
  console.log(
    `sidecars     ${sidecarsAwake} up · ${sidecarsAsleep.length} asleep · ${sidecarsDown.length} down (${report.sidecars.total} total)`
  );
  for (const s of sidecars) {
    const mark = s.healthy ? '✓' : s.asleep ? '💤' : '✗';
    const note = s.asleep ? ' (asleep — power monitor, despierta on-demand)' : '';
    // latencyMs = liveness (/live). Si el readiness profundo (/health)
    // está degradado se muestra aparte — no confundir con "por caer".
    const deepNote =
      s.healthLatencyMs && s.healthLatencyMs > 800 ? ` · health profundo ${s.healthLatencyMs}ms` : '';
    console.log(`  ${mark} ${s.name} :${s.port} (${s.latencyMs}ms)${note}${deepNote}`);
  }
  if (power.available) {
    console.log(`power        modo=${power.mode ?? '?'} · ${power.asleep?.length ?? 0} dormidos${power.asleep?.length ? ` (${power.asleep.map((s) => s.service).join(', ')})` : ''}`);
  } else {
    console.log(`power        ${power.note ?? 'no disponible'} — asleep no distinguible de down`);
  }

  for (const w of web) {
    const status = w.url
      ? `${w.url} HTTP ${w.statusCode}${w.retried ? ' (ok tras retry)' : ''}`
      : w.error === 'timeout'
        ? 'DOWN (timeout — posible saturación del host, no necesariamente caído)'
        : `DOWN (HTTP ${w.statusCode ?? w.error ?? 'sin respuesta'})`;
    console.log(`web          ${w.name.padEnd(13)} ${status}`);
  }

  console.log(`datos        postgres:${data.postgres ? 'up' : 'DOWN'} redis:${data.redis ? `up${data.redisDetail ? ` (${data.redisDetail})` : ''}` : 'DOWN'}`);
  console.log(`scribe       :8790 ${scribe ? 'up' : 'down (hooks usan fallback capture.mjs)'}`);
  console.log(
    `remediate    24h: ${remediation.actions24h} acciones auto · ${remediation.escalated24h} escalations${remediation.pending.length ? ` (${remediation.pending.join(', ')})` : ''}`
  );
  if (squat.available) {
    console.log(`squatters    ${squat.squatters.length} huérfanos · ${squat.resourceHogs.length} resource hogs`);
    for (const s of squat.squatters) {
      console.log(`  ⚠ ${s.servicePort ? 'PUERTO DE SERVICIO' : s.kind} :${s.port} pid:${s.pid} ${s.exe ?? '(sin exe)'}${s.killable ? ' [auto-remediate lo mata]' : ''}`);
    }
    for (const h of squat.resourceHogs) {
      console.log(`  ⚠ hog ${Math.round(h.rssBytes / 1048576)}MB pid:${h.pid} ${h.exe}`);
    }
  } else {
    console.log(`squatters    ${squat.note ?? 'no disponible'}`);
  }
  if (wiring.available) {
    console.log(
      `wiring-gate  ${wiring.ok ? '✓ sin regresión' : '⚠ DEUDA DE CONEXIONES EMPEORÓ'} (contrato hace ${wiring.contractAgeMin ?? '?'}min)`
    );
  } else {
    console.log(`wiring-gate  ${wiring.note}`);
  }
  if (docs.available) {
    console.log(`docs-verify  ${docs.ok ? '✓ docs vs disco OK' : `⚠ ${docs.summary}`}`);
  } else {
    console.log(`docs-verify  ${docs.note}`);
  }
  if (claims.available) {
    const c = claims.counts ?? {};
    console.log(
      `claims       ${claims.ok ? '✓' : '⚠'} ${c.PASS ?? 0} pass · ${c.WARN ?? 0} warn · ${c.FAIL ?? 0} FAIL · ${c.SKIP ?? 0} skip` +
        (claims.fails?.length ? ` — rotos: ${claims.fails.join(', ')}` : '')
    );
  } else {
    console.log(`claims       ${claims.note}`);
  }
  if (legal.available) {
    const c = legal.counts ?? {};
    console.log(
      `legal-gate   ${legal.blockers?.length ? `⚠ ${legal.blockers.length} verticales bloquean publicación` : '✓ sin bloqueos'} — covered:${c.covered ?? 0} partial:${c.partial ?? 0} pending:${c.pending ?? 0} exempt:${c.exempt ?? 0}`
    );
  } else {
    console.log(`legal-gate   ${legal.note}`);
  }

  if (mb.available) {
    const drift = [];
    if (mb.undocumented?.length) drift.push(`sin documentar: ${mb.undocumented.join(', ')}`);
    if (mb.phantom?.length) drift.push(`fantasma: ${mb.phantom.join(', ')}`);
    if (mb.portDrift?.length) drift.push(`puertos: ${mb.portDrift.join(', ')}`);
    if (mb.problems?.length) drift.push(...mb.problems);
    console.log(
      `placa-madre ${mb.slots} slots + ${mb.onboard} onboard · ${drift.length ? `⚠ drift (${drift.join(' · ')})` : '✓ sin drift'}${POST_STRICT ? ' [POST estricto]' : ''}`
    );
    if (mb.atRisk?.length) {
      console.log(`  ⚠ forecast (próximos a caer): ${mb.atRisk.join(', ')}`);
    }
  } else {
    console.log(`placa-madre ${mb.note}`);
  }

  if (cs) {
    const c = cs.compass;
    const s = cs.square;
    console.log(
      `compass      ${c.missing ? 'sin state' : `mode=${c.mode ?? '?'} campo_mas_debil=${c.weakestField ?? '?'} (hace ${c.ageMin ?? '?'}min)`}`
    );
    console.log(
      `escuadra     ${s.missing ? 'sin state' : `squareness=${s.squareness ?? '?'} status=${s.status ?? '?'} findings=${s.findings ?? '?'} alerts24h=${s.alerts24h ?? 0} (hace ${s.ageMin ?? '?'}min)`}`
    );
  }

  console.log('');
  if (critical.length === 0) {
    console.log('✓ Entorno sano — se puede iterar.');
  } else {
    console.log('✗ Críticos caídos:');
    for (const c of critical) console.log(`  - ${c}`);
    console.log('\nAcciones típicas:');
    console.log('  stack caído     → pm2 resurrect   (canónico: release + autorestart; auto-remediate lo hace solo si la flota entera cae)');
    console.log('  sidecars down   → pm2 resurrect   |   dev.mjs up --profile sidecars SOLO para iterar Rust (debug, sin autorestart)');
    console.log('  web down        → pm2 resurrect   |   npm run dev:all solo para debug del stack web');
    console.log('  Postgres/Redis  → levantar Docker Desktop / docker compose up');
  }
}

process.exit(report.ok ? 0 : 1);
