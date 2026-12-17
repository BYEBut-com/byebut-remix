#!/usr/bin/env node
/**
 * expire-approvals.mjs — Janitor de repair-approvals stale.
 *
 * Las approvals pending más viejas que APPROVAL_TTL_HOURS (default 48h)
 * se deniegan con rationale "expired_stale" — un pedido de hace días no
 * debería ejecutarse con contexto viejo (ej. sleep_service pedido desde
 * un panel manual). El agente puede re-pedirla con contexto fresco y, si
 * el gate lo permite, se auto-aprueba.
 *
 * Uso: node scripts/improvement-loop/expire-approvals.mjs [--dry-run]
 * Exit 0 siempre (janitor, no bloquea el loop).
 */
import { readFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DRY = process.argv.includes('--dry-run');
const TTL_H = parseFloat(process.env.APPROVAL_TTL_HOURS || '48');
const TTL_MS = TTL_H * 3600_000;
// Blue-green: las approvals viven en el slot ACTIVO (:9084 tras rebuild),
// no en el standby silent (:8084). Mismo archivo que lee Express.
function activeSidecarUrl() {
  try {
    const j = JSON.parse(
      readFileSync(join(ROOT, '.local-runtime', 'subagent-active.json'), 'utf8')
    );
    const u = j?.active?.['rust-autonomous-sidecar'];
    if (typeof u === 'string' && u.trim()) return u.trim().replace(/\/$/, '');
  } catch {}
  return null;
}
const BASE = process.env.SIDECAR_URL || activeSidecarUrl() || 'http://127.0.0.1:8084';

function loadEnv() {
  try {
    const txt = readFileSync(join(ROOT, '.env'), 'utf8');
    const env = {};
    for (const line of txt.split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return env;
  } catch {
    return {};
  }
}

const env = loadEnv();
const KEY = process.env.SIDECAR_API_KEY || env.SIDECAR_API_KEY || '';
const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY };

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers,
    signal: AbortSignal.timeout(20000),
    ...opts,
  });
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${path} → ${res.status}`);
  return res.json();
}

function log(entry) {
  const dir = join(ROOT, '.agents', 'data', 'improvement-loop');
  mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  appendFileSync(join(dir, `log-${day}.jsonl`), JSON.stringify({ ts: new Date().toISOString(), event: 'approval-janitor', ...entry }) + '\n');
}

// ── Capa 2: contexto del target ─────────────────────────────────────
// Una approval reciente también es stale si el objeto de la acción ya
// no existe o cambió de estado (ej. sleep_service sobre un servicio que
// ya está dormido, warning_clean sobre un path borrado).

let pm2Procs = null;
function pm2List() {
  if (pm2Procs) return pm2Procs;
  try {
    const out = execSync('pm2 jlist', { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] });
    pm2Procs = JSON.parse(out).map((p) => ({ name: p.name, status: p.pm2_env?.status }));
  } catch {
    pm2Procs = [];
  }
  return pm2Procs;
}

// service "rust-prediction-sidecar" → pm2 "byebut-prediction-sidecar"
function serviceProc(service) {
  const want = service.replace(/^rust-/, 'byebut-');
  return pm2List().find((p) => p.name === want) || null;
}

function pathExists(p) {
  const abs = isAbsolute(p) ? p : join(ROOT, p);
  return existsSync(abs);
}

// Devuelve null si el contexto sigue válido, o string con la razón de stale.
function staleContext(a) {
  const params = a.params || {};
  const action = a.action || '';
  // Acciones sobre servicios: sleep/wake/restart/sweep solo tienen sentido
  // si el servicio existe y está online (para sleep) — si ya está stopped
  // o no existe en pm2, la approval quedó sin objeto.
  if (typeof params.service === 'string' && params.service) {
    const proc = serviceProc(params.service);
    if (!proc) return `service '${params.service}' no existe en pm2`;
    // sleep/restart/sweep solo tienen sentido con el servicio corriendo;
    // un wake/start sobre algo ya online también es stale.
    const needsOnline = ['sleep_service', 'restart_service', 'sweep', 'uptime'].includes(action);
    const needsOffline = ['wake_service', 'start_service', 'resume_service'].includes(action);
    if (needsOnline && proc.status !== 'online') {
      return `service '${params.service}' está ${proc.status}, no online — la acción quedó sin objeto`;
    }
    if (needsOffline && proc.status === 'online') {
      return `service '${params.service}' ya está online — wake/start es no-op stale`;
    }
  }
  // Acciones sobre paths del workspace.
  for (const key of ['target_path', 'path', 'file', 'directory', 'dir']) {
    const v = params[key];
    if (typeof v === 'string' && v && (v.includes('/') || v.includes('\\') || v.includes('.'))) {
      if (!pathExists(v)) return `path '${v}' ya no existe en disco`;
    }
  }
  return null;
}

const data = await api('/api/v1/subagents/repair-approvals?status=pending');
const approvals = Array.isArray(data) ? data : data.approvals || data.items || [];
const now = Date.now();
let expired = 0;
const kept = [];

for (const a of approvals) {
  const requested = Date.parse(a.requested_at || a.created_at || 0);
  const ageH = Number.isFinite(requested) ? (now - requested) / 3600_000 : Infinity;
  const ctxReason = staleContext(a);
  const expiredByAge = ageH > TTL_H;
  if (!expiredByAge && !ctxReason) {
    kept.push({ id: a.id, age_h: Math.round(ageH * 10) / 10 });
    continue;
  }
  const rationale = ctxReason
    ? `stale_context: ${ctxReason}`
    : `expired_stale: ${Math.round(ageH)}h > TTL ${TTL_H}h — re-pedir con contexto fresco si sigue vigente`;
  const reason = ctxReason ? 'stale_context' : 'expired_stale';
  if (DRY) {
    console.log(`[dry-run] deny ${a.id} (${a.agent}/${a.action}) — ${rationale}`);
  } else {
    try {
      await api(`/api/v1/subagents/repair-approvals/${a.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'deny', decided_by: 'approval-janitor' }),
      });
      console.log(`deny ${a.id} (${a.agent}/${a.action}) — ${rationale}`);
    } catch (e) {
      console.log(`ERROR ${a.id}: ${e.message}`);
      kept.push({ id: a.id, error: e.message });
      continue;
    }
  }
  expired++;
  log({ id: a.id, agent: a.agent, action: a.action, age_h: Math.round(ageH), decision: 'deny', reason });
}

console.log(`approval-janitor: ${approvals.length} pending, ${expired} expired, ${kept.length} kept (TTL ${TTL_H}h + context check)${DRY ? ' [dry-run]' : ''}`);
