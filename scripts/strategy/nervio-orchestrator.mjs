#!/usr/bin/env node
// nervio-orchestrator.mjs — wrapper de orquestación con Nervio para coordinación multi-agente writes.
// Uso: node scripts/strategy/nervio-orchestrator.mjs --agent <name> --task <type> --param <k=v>... [--paths <p1,p2>]
// Env: BYEBUT_NERVIO_URL (default http://127.0.0.1:8080), SIDECAR_API_KEY
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile('.env'); } catch {}

const NERVIO_URL = process.env.BYEBUT_NERVIO_URL || 'http://127.0.0.1:8080';
const SWARM_BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const AGENT = arg('--agent');
const TASK_TYPE = arg('--task');
const PATHS = (arg('--paths', '') || '').split(',').filter(Boolean);

if (!AGENT || !TASK_TYPE) {
  console.error('uso: --agent <name> --task <type> --param <k=v>... [--paths <p1,p2>]');
  process.exit(1);
}

const params = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--param' && args[i + 1]) {
    const [k, v] = args[i + 1].split('=');
    if (k) params[k] = v || true;
  }
}

const taskId = `nervio-${AGENT}-${Date.now()}`;

// 1. Emitir write_intent antes de ejecutar
async function emitWriteIntent(paths) {
  if (!paths.length) return { admitted: true, reasons: [] };
  
  const payload = {
    from: 'orchestrator',
    kind: 'write_intent',
    task: taskId,
    paths,
    note: `Orquestador coordinando ${AGENT}`,
  };
  
  const r = await fetch(`${NERVIO_URL}/api/swarm/nervio/event`, {
    method: 'POST', headers: H, body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  
  const admitted = !j.decisions?.some(d => d.kind === 'reject');
  const reasons = j.decisions?.flatMap(d => d.reasons || []) || [];
  
  console.log(`NERVIO write_intent: ${admitted ? 'ADMIT' : 'REJECT'}`);
  if (!admitted) console.log(`  reasons: ${reasons.join(', ')}`);
  
  return { admitted, reasons };
}

// 2. Ejecutar agente
async function executeAgent(agent, taskType, params) {
  const body = {
    agent_name: agent,
    task_type: taskType,
    task_id: taskId,
    parameters: params,
  };
  const r = await fetch(`${SWARM_BASE}/api/v1/subagents/execute`, {
    method: 'POST', headers: H, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  console.log(`SWARM EXECUTION: HTTP ${r.status} success=${j.success !== false}`);
  return j;
}

// 3. Emitir implement después de success
async function emitImplement(paths) {
  if (!paths.length) return;
  
  const payload = {
    from: 'orchestrator',
    kind: 'implement',
    task: taskId,
    paths,
    note: `${AGENT} completó write`,
  };
  
  await fetch(`${NERVIO_URL}/api/swarm/nervio/event`, {
    method: 'POST', headers: H, body: JSON.stringify(payload),
  });
  console.log(`NERVIO implement: emitido`);
}

// 4. Emitir handoff para transferencia de control
async function emitHandoff(fromAgent, toAgent, paths) {
  if (!paths.length) return;
  
  const payload = {
    from: 'orchestrator',
    kind: 'custom:agent:handoff',
    task: taskId,
    paths,
    note: `from_agent:${fromAgent};to_agent:${toAgent}`,
  };
  
  await fetch(`${NERVIO_URL}/api/swarm/nervio/event`, {
    method: 'POST', headers: H, body: JSON.stringify(payload),
  });
  console.log(`NERVIO handoff: ${fromAgent} → ${toAgent}`);
}

// 5. Detectar paths de los parameters (heurística)
function inferPaths(params) {
  const paths = [];
  if (params.file_path) paths.push(params.file_path);
  if (params.target_path) paths.push(params.target_path);
  if (params.allowed_files) {
    for (const f of params.allowed_files) {
      if (typeof f === 'string') paths.push(f);
      else if (f.path) paths.push(f.path);
    }
  }
  return [...new Set(paths)]; // dedup
}

async function main() {
  console.log(`\n=== Nervio Orchestrator ===`);
  console.log(`agent=${AGENT} task=${TASK_TYPE}`);
  console.log(`taskId=${taskId}`);
  
  // Inferir paths si no se especificaron
  const inferredPaths = PATHS.length ? PATHS : inferPaths(params);
  console.log(`paths: ${inferredPaths.join(', ') || '(ninguno)'}`);
  
  // Write intent
  const intent = await emitWriteIntent(inferredPaths);
  if (!intent.admitted) {
    console.error('\n❌ REJECT por Nervio — task no ejecutado');
    console.error('   (el path está reservado por otro task)');
    process.exit(1);
  }
  
  // Ejecutar agente
  const result = await executeAgent(AGENT, TASK_TYPE, params);
  const success = result.success !== false;
  
  if (success) {
    // Emitir implement
    await emitImplement(inferredPaths);
    console.log('\n✓ Task completado con Nervio');
  } else {
    console.log('\n❌ Task falló — no se emite implement');
  }
  
  process.exit(success ? 0 : 1);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
