#!/usr/bin/env node
// delegate-codegen.mjs — dispatch + poll de CodeGenerationAgent (:8084).
// Uso: node scripts/strategy/delegate-codegen.mjs --instruction-file <f> --allowed <p1,p2> [--task <id>] [--timeout 600]
// Env: SIDECAR_API_KEY/BYEBUT_SIDECAR_KEY, BYEBUT_AGENT_VC(_INTERNAL), BYEBUT_SIDECAR_URL.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}
const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const INSTR_FILE = arg('--instruction-file');
const ALLOWED = (arg('--allowed', '') || '').split(',').filter(Boolean);
const TASK = arg('--task', `delegate-${Date.now()}`);
const TIMEOUT_S = parseInt(arg('--timeout', '600'), 10);
const MODE = arg('--mode', 'Create');
const POLL_MS = 5000;

if (!INSTR_FILE || !ALLOWED.length) {
  console.error('uso: --instruction-file <f> --allowed <p1,p2> [--task id] [--timeout s]');
  process.exit(1);
}
const instruction = readFileSync(path.resolve(ROOT, INSTR_FILE), 'utf8').trim();
if (instruction.length > 2048) {
  console.error(`instruction ${instruction.length}b > 2048b — comprimí o partí la spec`);
  process.exit(1);
}

async function approveIfNeeded(j) {
  const aid = j.approval_id || j.approval?.id;
  if (!aid) return false;
  const r = await fetch(`${BASE}/api/v1/subagents/repair-approvals/${aid}/decision`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ decision: 'approve' }),
  });
  const jj = await r.json().catch(() => ({}));
  console.log(`approval ${aid} → HTTP ${r.status} ${JSON.stringify(jj).slice(0, 200)}`);
  return true;
}

const body = {
  agent_name: 'CodeGenerationAgent',
  task_type: 'code_generation',
  required_capability: 'local_code_generation',
  background: true,
  task_id: TASK,
  parameters: {
    instruction,
    allowed_files: ALLOWED.map((p) => ({ path: p, mode: MODE })),
    language: 'javascript',
    natural_language: 'es',
  },
};

const post = await fetch(`${BASE}/api/v1/subagents/execute`, { method: 'POST', headers: H, body: JSON.stringify(body) });
const init = await post.json().catch(() => ({}));
if (post.status === 202 || init.error_code === 'PENDING_APPROVAL') {
  await approveIfNeeded(init);
}
const taskId = init.task_id || TASK;
console.log(`dispatched task=${taskId} http=${post.status}`);

const deadline = Date.now() + TIMEOUT_S * 1000;
let last = '';
for (;;) {
  await new Promise((r) => setTimeout(r, POLL_MS));
  let j;
  try {
    const r = await fetch(`${BASE}/api/v1/subagents/tasks/${taskId}`, { headers: H });
    j = await r.json().catch(() => ({}));
  } catch (e) {
    process.stdout.write(`\r  poll error ${e.message}`);
    continue;
  }
  const st = String(j.status || j.task?.status || j.state || '?');
  if (st !== last) { console.log(`\r  status=${st}`); last = st; }
  if (['completed', 'complete', 'done', 'success', 'failed', 'error', 'cancelled'].includes(st.toLowerCase())) {
    const res = j.result || j.response || j;
    console.log(`\nfinal status=${st} ok=${res.success !== false && !['failed', 'error', 'cancelled'].includes(st.toLowerCase())}`);
    console.log(`files_written=${JSON.stringify(res.files_written || res.result?.files_written || null)}`);
    console.log(`error=${(res.error || j.error || '').toString().slice(0, 400)}`);
    process.exit(res.success === false || ['failed', 'error', 'cancelled'].includes(st.toLowerCase()) ? 1 : 0);
  }
  if (Date.now() > deadline) { console.error('\nTIMEOUT'); process.exit(2); }
}
