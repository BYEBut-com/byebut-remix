#!/usr/bin/env node
// predictive-decision.mjs — bridge prediction sidecar → swarm para decisiones anticipadas.
// Uso: node scripts/strategy/predictive-decision.mjs --agent <name> --task <type> --param <k=v>... [--confidence-threshold 0.7]
// Env: PREDICTION_SIDECAR_URL (default http://127.0.0.1:8087), SIDECAR_API_KEY
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile('.env'); } catch {}

const PRED_BASE = process.env.PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const SWARM_BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const AGENT = arg('--agent');
const TASK_TYPE = arg('--task');
const CONF_THRESHOLD = parseFloat(arg('--confidence-threshold', '0.7'));

if (!AGENT || !TASK_TYPE) {
  console.error('uso: --agent <name> --task <type> --param <k=v>... [--confidence-threshold N]');
  process.exit(1);
}

// Parse params
const params = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--param' && args[i + 1]) {
    const [k, v] = args[i + 1].split('=');
    if (k) params[k] = v || true;
  }
}

// 1. Consultar predictor para éxito de la tarea
async function predictSuccess(agent, taskType, params) {
  const body = {
    domain: 'agent_execution',
    query: `Will ${agent} succeed at ${taskType}?`,
    context: JSON.stringify({ agent: agent, task_type: taskType, params }),
    confidence_interval: 0.95,
  };
  const r = await fetch(`${PRED_BASE}/api/v1/predictions/classify`, {
    method: 'POST', headers: H, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return j;
}

// 2. Decisión basada en prediction
async function makeDecision(prediction) {
  const confidence = prediction.confidence || 0;
  const prediction_label = prediction.label || prediction.class || 'unknown';
  const shouldProceed = confidence >= CONF_THRESHOLD && prediction_label === 'success';
  
  console.log(`PREDICTION: label=${prediction_label} confidence=${confidence.toFixed(3)} threshold=${CONF_THRESHOLD}`);
  console.log(`DECISION: ${shouldProceed ? 'PROCEED' : 'SKIP'}`);
  
  return shouldProceed;
}

// 3. Ejecutar si la decisión es proceder
async function executeSwarmTask(agent, taskType, params) {
  const taskId = `pred-decision-${Date.now()}`;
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

// 4. Feedback loop: actualizar predictor con outcome real
async function recordFeedback(taskId, success, prediction) {
  const body = {
    domain: 'agent_execution',
    prediction_id: prediction.prediction_id,
    actual_outcome: success ? 'success' : 'failure',
    confidence: prediction.confidence,
  };
  await fetch(`${PRED_BASE}/api/v1/predictions/feedback`, {
    method: 'POST', headers: H, body: JSON.stringify(body),
  });
  console.log(`FEEDBACK RECORDED: actual=${success ? 'success' : 'failure'}`);
}

async function main() {
  console.log(`\n=== Predictive Decision Bridge ===`);
  console.log(`agent=${AGENT} task=${TASK_TYPE}`);
  console.log(`params: ${JSON.stringify(params)}`);
  
  const prediction = await predictSuccess(AGENT, TASK_TYPE, params);
  const shouldProceed = await makeDecision(prediction);
  
  if (!shouldProceed) {
    console.log('\nSKIPPED by prediction — task not executed');
    process.exit(0);
  }
  
  const result = await executeSwarmTask(AGENT, TASK_TYPE, params);
  const success = result.success !== false;
  
  await recordFeedback(result.task_id, success, prediction);
  
  console.log(`\nFINAL: success=${success}`);
  process.exit(success ? 0 : 1);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
