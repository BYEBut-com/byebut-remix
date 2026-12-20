#!/usr/bin/env node
/**
 * mission-bridge.mjs — Puente de aprobaciones: el veredicto humano vive
 * en la conversación con Devin, no dentro del swarm.
 *
 * Flujo: swarm ejecuta misión/task → un step con write_scope pega en
 * repair_policy::gate → pending_approval persistido → ESTE script lo
 * lista formateado → el humano decide acá → approve/deny se postea a
 * :8084 → el sidecar re-ejecuta la acción UNA sola vez (approval_id
 * consumido por el gate).
 *
 * Uso:
 *   node scripts/mission-bridge.mjs pending            # cola de aprobaciones
 *   node scripts/mission-bridge.mjs show <id>          # detalle completo
 *   node scripts/mission-bridge.mjs approve <id> [--by nombre]
 *   node scripts/mission-bridge.mjs deny <id> [--by nombre] [--reason "..."]
 *   node scripts/mission-bridge.mjs watch [--interval 5000]  # poll continuo
 *   node scripts/mission-bridge.mjs mission <name>     # ejecuta misión :8084
 *
 * Env: SIDECAR_API_KEY (de .env), SIDECAR_URL (default http://127.0.0.1:8084)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = {};
for (const f of ['.env', '.env.local']) {
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}
const BASE = process.env.SIDECAR_URL || env.SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || env.SIDECAR_API_KEY || '';

async function api(method, p, body, timeoutMs = 30000) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`Sidecar returned invalid JSON: ${method} ${p} (HTTP ${res.status})`, { cause: error });
  }
  if (!res.ok) {
    throw new Error(`Sidecar request failed: ${method} ${p} returned HTTP ${res.status}`);
  }
  return { status: res.status, json };
}

function summarizeParams(params) {
  if (!params || typeof params !== 'object') return '';
  const parts = [];
  for (const k of ['path', 'target_path', 'file', 'query', 'pattern', 'goal', 'prompt', 'command', 'service', 'reason']) {
    if (params[k] != null) {
      const v = String(params[k]);
      parts.push(`${k}=${v.length > 120 ? v.slice(0, 117) + '…' : v}`);
    }
  }
  if (!parts.length) parts.push(JSON.stringify(params).slice(0, 200));
  return parts.join('  ');
}

function fmtApproval(a) {
  const p = a.params || {};
  return [
    `▸ ${a.id || a.approval_id || '?'}`,
    `  agente: ${a.agent || p.agent || '?'}  acción: ${a.action || p.task_type || '?'}`,
    `  params: ${summarizeParams(p)}`,
    `  estado: ${a.status || '?'}  creado: ${a.created_at || a.created || '?'}`,
    `  fingerprint: ${a.fingerprint || '?'}`,
  ].join('\n');
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'pending') {
  const { status, json } = await api('GET', '/api/v1/subagents/repair-approvals?status=pending');
  const list = json.approvals || json.items || json.pending || (Array.isArray(json) ? json : []);
  if (!list.length) { console.log('Sin aprobaciones pendientes.'); process.exit(0); }
  console.log(`⏳ ${list.length} aprobación(es) pendiente(s):\n`);
  for (const a of list) console.log(fmtApproval(a) + '\n');
} else if (cmd === 'show') {
  const id = args[0];
  if (!id) { console.error('uso: show <id>'); process.exit(1); }
  const { status, json } = await api('GET', `/api/v1/subagents/repair-approvals?status=pending`);
  const list = json.approvals || json.items || json.pending || (Array.isArray(json) ? json : []);
  const a = list.find((x) => (x.id || x.approval_id) === id) || list.find((x) => JSON.stringify(x).includes(id));
  if (!a) { console.error(`no encontrado: ${id}`); process.exit(1); }
  console.log(JSON.stringify(a, null, 2));
} else if (cmd === 'approve' || cmd === 'deny') {
  const id = args[0];
  const byIdx = args.indexOf('--by');
  const by = byIdx >= 0 ? args[byIdx + 1] : 'devin-bridge';
  const rIdx = args.indexOf('--reason');
  const reason = rIdx >= 0 ? args[rIdx + 1] : undefined;
  if (!id) { console.error(`uso: ${cmd} <id> [--by nombre] [--reason "..."]`); process.exit(1); }
  const decision = cmd === 'approve' ? 'approve' : 'deny';
  const body = { decision, decided_by: by };
  if (reason) body.reason = reason;
  // approve re-ejecuta la acción sincrónicamente en el sidecar — puede tardar minutos (LLM)
  const { status, json } = await api('POST', `/api/v1/subagents/repair-approvals/${id}/decision`, body, 300000);
  console.log(`HTTP ${status}`);
  console.log(JSON.stringify(json, null, 2).slice(0, 3000));
  if (decision === 'approve') console.log('\n✓ aprobado — el sidecar re-ejecuta la acción automáticamente (approval_id de un solo uso).');
} else if (cmd === 'watch') {
  const iIdx = args.indexOf('--interval');
  const interval = iIdx >= 0 ? parseInt(args[iIdx + 1], 10) : 5000;
  const seen = new Set();
  console.log(`[watch] polling ${BASE}/api/v1/subagents/repair-approvals cada ${interval}ms — Ctrl+C para salir`);
  for (;;) {
    try {
      const { json } = await api('GET', '/api/v1/subagents/repair-approvals?status=pending');
      const list = json.approvals || json.items || json.pending || (Array.isArray(json) ? json : []);
      for (const a of list) {
        const id = a.id || a.approval_id || JSON.stringify(a).slice(0, 80);
        if (!seen.has(id)) {
          seen.add(id);
          console.log(`\n🔔 NUEVA APROBACIÓN PENDIENTE:\n${fmtApproval(a)}\n→ decidir: node scripts/mission-bridge.mjs approve|deny ${id}`);
        }
      }
    } catch (e) { console.error('[watch] error:', e.message); }
    await new Promise((r) => setTimeout(r, interval));
  }
} else if (cmd === 'mission') {
  const name = args[0];
  if (!name) { console.error('uso: mission <name>'); process.exit(1); }
  const pIdx = args.indexOf('--plan-only');
  const body = pIdx >= 0 ? { plan_only: true } : { background: true };
  const { status, json } = await api('POST', `/api/v1/subagents/mission/${name}`, body);
  console.log(`HTTP ${status}`);
  console.log(JSON.stringify(json, null, 2).slice(0, 4000));
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0] + '*/');
  process.exit(cmd ? 1 : 0);
}
