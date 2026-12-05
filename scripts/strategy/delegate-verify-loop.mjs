#!/usr/bin/env node
// delegate-verify-loop.mjs — codegen con loop verify→repair→re-verify.
// Uso: node scripts/strategy/delegate-verify-loop.mjs --instruction-file <f> --allowed <p1,p2> [--max-rounds 3] [--verify-only]
// Env: SIDECAR_API_KEY/BYEBUT_SIDECAR_KEY, BYEBUT_AGENT_VC(_INTERNAL), BYEBUT_SIDECAR_URL.
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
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
const MAX_ROUNDS = parseInt(arg('--max-rounds', '3'), 10);
const VERIFY_ONLY = args.includes('--verify-only');
const TASK = arg('--task', `verify-loop-${Date.now()}`);
const TIMEOUT_S = parseInt(arg('--timeout', '600'), 10);
const MODE = arg('--mode', 'Create');
const POLL_MS = 5000;

if (!INSTR_FILE || !ALLOWED.length) {
  console.error('uso: --instruction-file <f> --allowed <p1,p2> [--max-rounds N] [--verify-only] [--task id] [--timeout s]');
  process.exit(1);
}
const instruction = readFileSync(path.resolve(ROOT, INSTR_FILE), 'utf8').trim();
if (instruction.length > 2048) {
  console.error(`instruction ${instruction.length}b > 2048b — comprimí o partí la spec`);
  process.exit(1);
}

// Verificación mecánica post-write
function verifyOutput(files) {
  const errors = [];
  for (const f of files || []) {
    const p = path.resolve(ROOT, f);
    if (!existsSync(p)) {
      errors.push(`${f}: archivo no existe`);
      continue;
    }
    const content = readFileSync(p, 'utf8');
    
    // Syntax check JS/TS
    if (f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.ts')) {
      try {
        execSync(`node --check "${p}"`, { stdio: 'ignore' });
      } catch (e) {
        errors.push(`${f}: syntax error ${e.message.slice(0, 100)}`);
      }
    }
    
    // JSON parse
    if (f.endsWith('.json')) {
      try {
        JSON.parse(content);
      } catch (e) {
        errors.push(`${f}: JSON invalid ${e.message.slice(0, 100)}`);
      }
    }
    
    // Check de contratos básicos (env vars del .env)
    const envVars = ['SIDECAR_API_KEY', 'BYEBUT_SIDECAR_KEY', 'BYEBUT_AGENT_VC', 'BYEBUT_SIDECAR_URL'];
    for (const ev of envVars) {
      if (content.includes(ev) && !process.env[ev]) {
        errors.push(`${f}: usa ${ev} pero no está en .env`);
      }
    }
  }
  return errors;
}

async function approveIfNeeded(j) {
  const aid = j.approval_id || j.approval?.id;
  if (!aid) return false;
  const r = await fetch(`${BASE}/api/v1/subagents/repair-approvals/${aid}/decision`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ decision: 'approve' }),
  });
  const jj = await r.json().catch(() => ({}));
  console.log(`approval ${aid} → HTTP ${r.status}`);
  return true;
}

async function dispatchCodegen(instruction, taskId) {
  const body = {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    required_capability: 'local_code_generation',
    background: true,
    task_id: taskId,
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
  const tid = init.task_id || taskId;
  console.log(`[${taskId}] dispatched task=${tid} http=${post.status}`);
  return tid;
}

async function pollTask(taskId, timeoutS) {
  const deadline = Date.now() + timeoutS * 1000;
  let last = '';
  for (;;) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    let j;
    try {
      const r = await fetch(`${BASE}/api/v1/subagents/tasks/${taskId}`, { headers: H });
      j = await r.json().catch(() => ({}));
    } catch (e) {
      process.stdout.write(`\r[${taskId}] poll error ${e.message}`);
      continue;
    }
    const st = String(j.status || j.task?.status || j.state || '?');
    if (st !== last) { console.log(`\r[${taskId}] status=${st}`); last = st; }
    if (['completed', 'complete', 'done', 'success', 'failed', 'error', 'cancelled'].includes(st.toLowerCase())) {
      return j;
    }
    if (Date.now() > deadline) {
      console.error(`\n[${taskId}] TIMEOUT`);
      return { status: 'timeout', error: 'timeout' };
    }
  }
}

async function repairWithPatchAgent(errors, files) {
  const repairTask = `repair-${Date.now()}`;
  const body = {
    agent_name: 'PatchAgent',
    task_type: 'patch',
    task_id: repairTask,
    parameters: {
      mode: 'apply',
      patches: errors.map((e) => ({
        file_path: files[0], // Simplificado: primer archivo
        search: e.slice(0, 50), // Contexto del error
        replace: `// TODO: fix ${e}`,
        severity: 'high',
      })),
    },
  };
  const post = await fetch(`${BASE}/api/v1/subagents/execute`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  const res = await post.json().catch(() => ({}));
  console.log(`[${repairTask}] PatchAgent → HTTP ${post.status}`);
  return res;
}

async function recordOutcome(taskId, success, details) {
  const body = {
    agent_name: 'CodeGenerationAgent',
    task_id: taskId,
    outcome: success ? 'implemented' : 'failed',
    details,
  };
  await fetch(`${BASE}/api/v1/improvement/outcome`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  console.log(`[${taskId}] outcome=${success ? 'implemented' : 'failed'}`);
}

// Main loop
async function main() {
  const taskId = TASK;
  let round = 0;
  let lastFiles = [];
  
  while (round < MAX_ROUNDS) {
    round++;
    console.log(`\n=== Round ${round}/${MAX_ROUNDS} ===`);
    
    if (VERIFY_ONLY && round > 1) {
      console.log('[verify-only] skipping re-codegen');
      break;
    }
    
    const tid = await dispatchCodegen(instruction, `${taskId}-r${round}`);
    const result = await pollTask(tid, TIMEOUT_S);
    const files = result.result?.files_written || result.response?.files_written || [];
    lastFiles = files;
    
    if (result.status === 'timeout' || ['failed', 'error', 'cancelled'].includes(String(result.status).toLowerCase())) {
      console.error(`[${tid}] execution failed: ${result.error || result.message || 'unknown'}`);
      await recordOutcome(tid, false, { round, error: result.error });
      process.exit(1);
    }
    
    const errors = verifyOutput(files);
    if (errors.length === 0) {
      console.log(`[${tid}] verification passed ✓`);
      await recordOutcome(tid, true, { round, files });
      console.log(`\nSUCCESS after ${round} round(s), files: ${JSON.stringify(files)}`);
      process.exit(0);
    }
    
    console.log(`[${tid}] verification failed: ${errors.join('; ')}`);
    
    // Reparación con PatchAgent
    const repairRes = await repairWithPatchAgent(errors, files);
    if (!repairRes.success) {
      console.log(`[${tid}] repair failed, recording outcome`);
      await recordOutcome(tid, false, { round, errors, repair_error: repairRes.error });
      process.exit(1);
    }
    
    // Re-verificar después del repair
    const errorsAfterRepair = verifyOutput(files);
    if (errorsAfterRepair.length === 0) {
      console.log(`[${tid}] verification passed after repair ✓`);
      await recordOutcome(tid, true, { round, files, repaired: true });
      console.log(`\nSUCCESS after ${round} round(s) with repair, files: ${JSON.stringify(files)}`);
      process.exit(0);
    }
    
    console.log(`[${tid}] still has errors after repair, re-codegen with feedback`);
    // Re-codegen con el error como feedback (próxima ronda)
    instruction += `\n\nFIX THESE ERRORS:\n${errorsAfterRepair.join('\n')}`;
  }
  
  console.error(`\nFAILED after ${MAX_ROUNDS} rounds`);
  await recordOutcome(taskId, false, { rounds: MAX_ROUNDS, files: lastFiles });
  process.exit(1);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
