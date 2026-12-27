#!/usr/bin/env node
/**
 * dispatch-actions.mjs — Delega las acciones de debate_actions.jsonl al swarm.
 *
 * Loop 24/7 con regulador:
 *   ledger (pending) → pre-flight agente existe → POST execute (background)
 *   → anchor en blockchain L1 (attestation kind=debate_action)
 *   → poll /tasks/{id} → outcome medido (wall_time_ms, success)
 *   → anchor outcome (kind=debate_action_outcome) + ledger status update
 *
 * Regulador (env):
 *   BYEBUT_DEBATE_MAX_ACTIONS   máx acciones por corrida (default 7)
 *   BYEBUT_DEBATE_DISPATCH_DELAY_MS  delay entre dispatches (default 5000)
 *   BYEBUT_DEBATE_TASK_TIMEOUT_MS    timeout por task (default 900000 = 15min)
 *   BYEBUT_DEBATE_AUTO_APPROVE      auto-aprobar repair-approvals (default on)
 *
 * Uso:
 *   node scripts/debate/dispatch-actions.mjs [--dry-run] [--max N] [--status pending]
 *
 * Auth: SIDECAR_API_KEY + BYEBUT_AGENT_VC de .env (mismo contrato que dojo/runner).
 */

import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const env = {};
for (const l of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
  // OJO: .env es CRLF — '.' no matchea '\r', hay que sacarlo antes del '$'.
  const m = l.replace(/\r$/, '').match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const SIDECAR = process.env.SIDECAR_URL || 'http://127.0.0.1:9084';
const FALLBACK = 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || env.BYEBUT_AGENT_VC || '';
const L1 = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const LEDGER = join(ROOT, '.agents/data/debate_actions.jsonl');

const DRY_RUN = process.argv.includes('--dry-run');
const AUTO_APPROVE = process.env.BYEBUT_DEBATE_AUTO_APPROVE !== 'off';
const MAX_ACTIONS = parseInt(process.env.BYEBUT_DEBATE_MAX_ACTIONS || '7', 10);
const DELAY_MS = parseInt(process.env.BYEBUT_DEBATE_DISPATCH_DELAY_MS || '5000', 10);
const TASK_TIMEOUT_MS = parseInt(process.env.BYEBUT_DEBATE_TASK_TIMEOUT_MS || '900000', 10);
const STATUS_FILTER = process.argv.includes('--status')
  ? process.argv[process.argv.indexOf('--status') + 1]
  : 'pending';
const MAX_ARG = process.argv.includes('--max')
  ? parseInt(process.argv[process.argv.indexOf('--max') + 1], 10)
  : MAX_ACTIONS;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(base, method, path, body, timeoutMs = 30000) {
  const res = await signedFetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-sidecar-key': KEY,
      ...(VC ? { 'x-agent-vc': VC } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { status: res.status, json };
}
const sidecar = async (m, p, b, t) => {
  let r = await api(SIDECAR, m, p, b, t);
  if (r.status === 0 || r.status >= 500) r = await api(FALLBACK, m, p, b, t);
  return r;
};

async function anchor(kind, refId, payload) {
  try {
    const r = await api(L1, 'POST', '/api/v1/blockchain-l1/anchor',
      { kind, ref_id: refId, payload }, 15000);
    return r.json?.attestation?.hash || r.json?.attestation?.anchor_id || null;
  } catch (e) {
    console.warn(`[anchor] ${kind}/${refId} falló: ${e.message}`);
    return null;
  }
}

// ─── leer ledger ─────────────────────────────────────────────────────
if (!existsSync(LEDGER)) { console.error(`No existe ${LEDGER}`); process.exit(1); }
const lines = readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean);
const items = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const pending = items.filter((a) => (a.status || 'pending') === STATUS_FILTER).slice(0, MAX_ARG);
console.log(`[dispatch] ${pending.length} acciones ${STATUS_FILTER} (de ${items.length} en ledger)`);
if (!pending.length) process.exit(0);

// ─── pre-flight: agentes registrados ─────────────────────────────────
const agentsRes = await sidecar('GET', '/api/v1/subagents/agents');
const registered = new Set();
const arr = agentsRes.json?.agents || agentsRes.json || [];
for (const a of Array.isArray(arr) ? arr : Object.keys(arr)) registered.add(a.name || a.agent || a);
console.log(`[dispatch] ${registered.size} agentes registrados`);

// ─── adapters por agente ──────────────────────────────────────────────
// Agentes con schema estricto (deny_unknown_fields) necesitan parameters
// con la forma exacta de su request. El wrapper genérico {action:...}
// es rechazado. Cada adapter devuelve {parameters, required_capability?}
// o null si la acción no trae los hints necesarios.
const AGENT_ADAPTERS = {
  // CodeGenerationRequest: {instruction, allowed_files[{path,mode}],
  //   evidence_files?, language?, natural_language?, target_workspace?,
  //   spec_chunks?} — deny_unknown_fields, nada extra.
  // WriteMode: Create | Overwrite | Append. OJO: post_write_gate rechaza
  // contenido con '###FILE' literal → archivos que contienen ese marker
  // (como el propio parser) no se pueden escribir por esta vía.
  CodeGenerationAgent: (action) => {
    const cg = action.codegen;
    if (!cg?.path) return null;
    return {
      required_capability: 'local_code_generation',
      parameters: {
        instruction: `${action.title}\n\n${action.detail || ''}\nEvidencia: ${action.evidence || 'n/a'}`,
        allowed_files: [{ path: cg.path, mode: cg.mode || 'Create' }],
        language: cg.language || 'rust',
        natural_language: 'es',
      },
    };
  },
  // SecurityAgent (audit_file): exige `content`, `file_path` o `dir_path` —
  // el wrapper genérico {task} caía en caller_error → DLQ permanente
  // (caso real: acción decide "enforce progresivo" → 54ms fail, 2026-12-27).
  // Se mapea a file_path del perímetro más relevante según keywords del
  // texto; sin match cae a `content` inline con el brief de la acción.
  SecurityAgent: (action) => {
    const text = `${action.title || ''} ${action.detail || ''} ${action.evidence || ''}`;
    const file_path = /aduana|gateway|enforce|per[ií]metr|honeytoken|\b403\b/i.test(text)
      ? 'rust-dev-core-gateway/src/config.rs'
      : /hmac|sidecar.?auth|firma|s2s|service.to.service/i.test(text)
        ? 'rust-shared-modules/src/sidecar_auth.rs'
        : undefined;
    return {
      parameters: file_path
        ? { file_path, mode: 'audit_file' }
        : {
            mode: 'audit_file',
            content:
              `Acción de debate ${action.task_id} (${action.priority || '?'}/${action.kind || '?'}): ${action.title}\n\n` +
              `${action.detail || ''}\n\nEvidencia: ${action.evidence || 'n/a'}\nTema: ${action.theme || 'n/a'}`,
          },
    };
  },
};

// ─── dispatch sequencial con regulador ───────────────────────────────
const dispatched = [];
for (const [idx, action] of pending.entries()) {
  const agent = action.suggested_agent && action.suggested_agent !== 'humano'
    ? action.suggested_agent : 'ImprovementDiscoveryAgent';
  const actionId = action.task_id || `dba_${Date.now()}_${idx}`;

  if (!registered.has(agent)) {
    console.warn(`[dispatch] ⚠ ${agent} NO está registrado — skip ${action.title?.slice(0, 60)}`);
    continue;
  }

  const taskPayload = {
    title: action.title,
    detail: action.detail,
    priority: action.priority,
    kind: action.kind,
    evidence: action.evidence,
    theme: action.theme,
    source_debate: action.source_debate,
    debate_action_id: actionId,
  };

  if (DRY_RUN) {
    console.log(`[dry] ${idx + 1}/${pending.length} → ${agent}: ${action.title}`);
    continue;
  }

  // Adapter por agente: schema estricto > wrapper genérico
  const adapted = AGENT_ADAPTERS[agent]?.(action);
  if (AGENT_ADAPTERS[agent] && !adapted) {
    console.warn(`[dispatch] ⚠ ${agent} requiere hints (action.codegen.path) — skip "${action.title?.slice(0, 50)}"`);
    continue;
  }

  const execBody = {
    background: true,
    agent_name: agent,
    task_type: 'execute',
    task: adapted
      ? undefined
      : `ACCION DE DEBATE ${action.priority}/${action.kind}: ${action.title}\n\nDetalle: ${action.detail}\nEvidencia del debate: "${action.evidence || ''}"\nRespondé con el resultado de la ejecución y qué mediste.`,
    // Sin `adapted`: el contexto ya viaja en `task` — mandar
    // {debate_action, action} rompía agentes con deny_unknown_fields
    // (CodeGenerationAgent: "unknown field `debate_action`").
    parameters: adapted?.parameters ?? {},
    ...(adapted?.required_capability ? { required_capability: adapted.required_capability } : {}),
    repo: 'byebut-remix',
  };

  const r = await sidecar('POST', '/api/v1/subagents/execute', execBody, 90000);
  const taskId = r.json?.task_id;
  if (r.status >= 400 || !taskId) {
    console.warn(`[dispatch] ✗ ${agent} rechazó: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
    await anchor('debate_action_rejected', actionId, { ...taskPayload, http: r.status, resp: r.json });
    continue;
  }

  console.log(`[dispatch] ✓ ${idx + 1}/${pending.length} ${agent} ← "${action.title.slice(0, 60)}" task=${taskId.slice(0, 8)}`);
  dispatched.push({ action, agent, taskId, actionId });

  // Anchor del dispatch (spec + task_id) — la ejecución queda attestada
  const hash = await anchor('debate_action', actionId, {
    ...taskPayload, agent, task_id: taskId, dispatched_at: new Date().toISOString(),
  });
  console.log(`[anchor] debate_action/${actionId.slice(-12)} → ${hash ? hash.slice(0, 16) + '…' : 'FAIL'}`);

  if (idx < pending.length - 1) await sleep(DELAY_MS); // regulador de intensidad
}

// ─── poll de outcomes + anchor de medición ───────────────────────────
if (!dispatched.length) { console.log('[dispatch] nada despachado'); process.exit(0); }
console.log(`\n[dispatch] ${dispatched.length} tasks corriendo — polleo outcomes (timeout ${TASK_TIMEOUT_MS / 60000}min c/u)...`);

const TERMINAL = new Set(['completed', 'failed', 'error', 'cancelled', 'canceled', 'timeout', 'rejected']);
for (const d of dispatched) {
  const deadline = Date.now() + TASK_TIMEOUT_MS;
  let status = 'running';
  let last = null;
  while (Date.now() < deadline && !TERMINAL.has(status)) {
    await sleep(15000);
    const t = await sidecar('GET', `/api/v1/subagents/tasks/${d.taskId}`, null, 20000);
    last = t.json;
    status = last?.status || 'unknown';
    // pending_approval → auto-approve si está habilitado y seguir polleando
    const err = last?.error || last?.result?.error || '';
    const approvalId = (err.match(/pending_approval:([\w-]+)/) || [])[1]
      || last?.result?.approval_id;
    if (approvalId && AUTO_APPROVE) {
      console.log(`[approve] ${d.agent} task=${d.taskId.slice(0, 8)} approval=${approvalId}`);
      await sidecar('POST', `/api/v1/subagents/repair-approvals/${approvalId}/decision`, { decision: 'approve' }, 20000);
      status = 'running'; // la task vuelve a correr tras la aprobación
    } else if (status === 'pending_approval' || status === 'pending') {
      status = 'running'; // estados intermedios: no terminales
    }
  }
  if (!TERMINAL.has(status)) status = 'timeout';
  // OJO: la API devuelve {status, response:{success, wall_time_ms, result,...}}
  const resp = last?.response || {};
  const res = resp.result || {};
  const wallMs = resp.wall_time_ms ?? last?.wall_time_ms ?? res.wall_time_ms ?? null;
  const execMs = resp.execution_time_ms ?? last?.execution_time_ms ?? res.execution_time_ms ?? null;
  const success = status === 'completed' && (resp.success ?? last?.success ?? res.success ?? false);
  console.log(`[outcome] ${d.agent} "${d.action.title.slice(0, 50)}" → ${status} success=${success} wall=${wallMs}ms exec=${execMs}ms`);

  // Ledger update: releer fresco en cada iteración (items queda stale si no)
  const fresh = existsSync(LEDGER)
    ? readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)
    : items;
  const updated = fresh.map((a) => a.task_id === d.actionId || a.task_id === d.action.task_id
    ? { ...a, status: success ? 'done' : status === 'timeout' ? 'timeout' : 'failed', task_id_sidecar: d.taskId, wall_time_ms: wallMs, execution_time_ms: execMs, finished_at: new Date().toISOString() }
    : a);
  writeFileSync(LEDGER, updated.map((a) => JSON.stringify(a)).join('\n') + '\n');

  await anchor('debate_action_outcome', d.actionId, {
    agent: d.agent, task_id: d.taskId, status, success, wall_time_ms: wallMs,
    execution_time_ms: execMs, error: resp.error || res.error || last?.error || null,
    measured_at: new Date().toISOString(),
  });
}
console.log('[dispatch] DONE — ledger + blockchain actualizados');
