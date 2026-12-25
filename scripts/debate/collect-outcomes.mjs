#!/usr/bin/env node
/**
 * collect-outcomes.mjs — Recovery: colecta outcomes de tasks ya despachadas.
 *
 * Uso:
 *   node scripts/debate/collect-outcomes.mjs \
 *     --map d0e7137d=dba_1797402300355_mfhdh2 \
 *     --map 73ef299c=dba_1797402300355_14ypd4 ...
 *
 * Para cada par (prefijo_task_id=action_id del ledger):
 *   GET /tasks (lista) → matchea por prefijo → espera estado terminal
 *   → actualiza ledger (status, wall/exec ms) → anchor L1 debate_action_outcome.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const env = {};
for (const l of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
  const m = l.replace(/\r$/, '').match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const SIDECAR = process.env.SIDECAR_URL || 'http://127.0.0.1:9084';
const KEY = process.env.SIDECAR_API_KEY || env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || env.BYEBUT_AGENT_VC || '';
const L1 = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const LEDGER = join(ROOT, '.agents/data/debate_actions.jsonl');
const TIMEOUT_MS = parseInt(process.env.BYEBUT_DEBATE_TASK_TIMEOUT_MS || '900000', 10);

const maps = [];
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--map' && process.argv[i + 1]) {
    const [prefix, actionId] = process.argv[++i].split('=');
    maps.push({ prefix, actionId });
  }
}
if (!maps.length) { console.error('sin --map prefix=actionId'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const H = { 'Content-Type': 'application/json', 'x-sidecar-key': KEY, ...(VC ? { 'x-agent-vc': VC } : {}) };

async function listTasks() {
  const r = await signedFetch(`${SIDECAR}/api/v1/subagents/tasks`, { headers: H, signal: AbortSignal.timeout(20000) });
  return (await r.json()).tasks || [];
}
async function anchor(kind, refId, payload) {
  try {
    const r = await signedFetch(`${L1}/api/v1/blockchain-l1/anchor`, {
      method: 'POST', headers: H, body: JSON.stringify({ kind, ref_id: refId, payload }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json();
    return j?.attestation?.hash || j?.attestation?.anchor_id || null;
  } catch (e) { console.warn(`[anchor] falló: ${e.message}`); return null; }
}

const TERMINAL = new Set(['completed', 'failed', 'error', 'cancelled', 'canceled', 'timeout', 'rejected']);

for (const { prefix, actionId } of maps) {
  // resolver task completa por prefijo
  let tasks = await listTasks();
  let task = tasks.find((t) => t.task_id?.startsWith(prefix));
  if (!task) { console.warn(`[collect] ${prefix} no encontrado en /tasks`); continue; }
  const taskId = task.task_id;
  const agent = task.agent_name;

  // esperar estado terminal
  const deadline = Date.now() + TIMEOUT_MS;
  while (!TERMINAL.has(task.status) && Date.now() < deadline) {
    await sleep(10000);
    tasks = await listTasks();
    task = tasks.find((t) => t.task_id === taskId) || task;
  }
  if (!TERMINAL.has(task.status)) task.status = 'timeout';

  const resp = task.response || {};
  const wallMs = resp.wall_time_ms ?? null;
  const execMs = resp.execution_time_ms ?? null;
  const success = task.status === 'completed' && (resp.success ?? false);
  console.log(`[outcome] ${agent} ${taskId.slice(0, 8)} → ${task.status} success=${success} wall=${wallMs}ms exec=${execMs}ms`);

  // ledger update (fresh read)
  const fresh = readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const action = fresh.find((a) => a.task_id === actionId);
  if (action) {
    Object.assign(action, {
      status: success ? 'done' : task.status === 'timeout' ? 'timeout' : 'failed',
      task_id_sidecar: taskId, agent: agent,
      wall_time_ms: wallMs, execution_time_ms: execMs,
      finished_at: new Date().toISOString(),
    });
    writeFileSync(LEDGER, fresh.map((a) => JSON.stringify(a)).join('\n') + '\n');
  } else {
    console.warn(`[collect] action ${actionId} no está en ledger`);
  }

  const hash = await anchor('debate_action_outcome', actionId, {
    agent, task_id: taskId, status: task.status, success, wall_time_ms: wallMs,
    execution_time_ms: execMs, error: resp.error || null, measured_at: new Date().toISOString(),
  });
  console.log(`[anchor] outcome/${actionId.slice(-12)} → ${hash ? hash.slice(0, 16) + '…' : 'FAIL'}`);
}
console.log('[collect] DONE');
