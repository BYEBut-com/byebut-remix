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
import { readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DRY = process.argv.includes('--dry-run');
const TTL_H = parseFloat(process.env.APPROVAL_TTL_HOURS || '48');
const TTL_MS = TTL_H * 3600_000;
const BASE = process.env.SIDECAR_URL || 'http://127.0.0.1:8084';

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
  const res = await fetch(`${BASE}${path}`, { headers, ...opts });
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${path} → ${res.status}`);
  return res.json();
}

function log(entry) {
  const dir = join(ROOT, '.agents', 'data', 'improvement-loop');
  mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  appendFileSync(join(dir, `log-${day}.jsonl`), JSON.stringify({ ts: new Date().toISOString(), event: 'approval-janitor', ...entry }) + '\n');
}

const data = await api('/api/v1/subagents/repair-approvals?status=pending');
const approvals = Array.isArray(data) ? data : data.approvals || data.items || [];
const now = Date.now();
let expired = 0;
const kept = [];

for (const a of approvals) {
  const requested = Date.parse(a.requested_at || a.created_at || 0);
  const ageH = Number.isFinite(requested) ? (now - requested) / 3600_000 : Infinity;
  if (ageH <= TTL_H) {
    kept.push({ id: a.id, age_h: Math.round(ageH * 10) / 10 });
    continue;
  }
  const rationale = `expired_stale: ${Math.round(ageH)}h > TTL ${TTL_H}h — re-pedir con contexto fresco si sigue vigente`;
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
  log({ id: a.id, agent: a.agent, action: a.action, age_h: Math.round(ageH), decision: 'deny', reason: 'expired_stale' });
}

console.log(`approval-janitor: ${approvals.length} pending, ${expired} expired, ${kept.length} kept (TTL ${TTL_H}h)${DRY ? ' [dry-run]' : ''}`);
