#!/usr/bin/env node
// byebut — CLI headless del swarm ByeBut.
// Habla directo con los sidecars (:8084 orquestador, :8087 predictor).
// Uso:
//   byebut agents                          lista subagentes registrados
//   byebut contracts                       contratos por agente
//   byebut execute --agent X --type T [--param k=v]...   ejecuta un agente
//   byebut mission <name> [--background] [--auto-execute]
//   byebut goal "<goal>" [--domain D] [--opportunity ID] [--plan-only]
//   byebut task <task_id>                      espera una task async existente
//   byebut workflow <file.json> [--background]
//   byebut pipeline --steps '<json>' [--background]
//   byebut pack <validate|install|list|info> [arg]   (delega a pack.mjs)
//   byebut health                          health de sidecars
//   byebut -p "<task>" [--agent X] [--type T]         shorthand execute
//   --json (global)    salida machine-readable: un solo JSON por comando,
//                      logs de progreso a stderr, errores como {"ok":false,...}
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* .env opcional */ }
const AUTONOMOUS = process.env.BYEBUT_AUTONOMOUS_URL || 'http://127.0.0.1:8084';
const PREDICTION = process.env.BYEBUT_PREDICTION_URL || 'http://127.0.0.1:8087';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';

// --json global: se detecta y remueve antes del dispatch.
const JSON_MODE = process.argv.includes('--json') || process.argv.includes('-j');
if (JSON_MODE) {
  const i = process.argv.findIndex((a) => a === '--json' || a === '-j');
  process.argv.splice(i, 1);
}

function die(msg, code = 1) {
  if (JSON_MODE) {
    console.error(JSON.stringify({ ok: false, error: String(msg) }));
  } else {
    console.error(`✗ ${msg}`);
  }
  process.exit(code);
}

function progress(msg) {
  if (JSON_MODE) console.error(msg);
  else console.log(msg);
}

function emit(data) {
  console.log(JSON.stringify(data, null, JSON_MODE ? 0 : 2));
}

function headers() {
  const h = { 'Content-Type': 'application/json' };
  if (SIDECAR_KEY) h['X-Sidecar-Key'] = SIDECAR_KEY;
  if (VC) h['x-agent-vc'] = VC;
  return h;
}

async function api(base, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) die(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return json;
}

function parseKV(args) {
  const params = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--param' || args[i] === '-p') {
      const [k, ...rest] = (args[++i] || '').split('=');
      if (k) params[k] = rest.join('=') || 'true';
    } else if (args[i].startsWith('--param=')) {
      const [k, ...rest] = args[i].slice(8).split('=');
      params[k] = rest.join('=') || 'true';
    } else if (args[i] === '--agent') {
      params.__agent = args[++i];
    } else if (args[i] === '--type') {
      params.__type = args[++i];
    } else if (args[i] === '--background' || args[i] === '-b') {
      params.__background = true;
    } else if (args[i] === '--auto-execute') {
      params.__auto_execute = true;
    } else if (args[i] === '--domain') {
      params.__domain = args[++i];
    } else if (args[i] === '--opportunity') {
      params.__opportunity = args[++i];
    } else if (args[i] === '--plan-only') {
      params.__plan_only = true;
    } else if (!args[i].startsWith('-')) {
      params.__positional = params.__positional || [];
      params.__positional.push(args[i]);
    }
  }
  return params;
}

async function pollTask(taskId, timeoutMs = 600_000) {
  const start = Date.now();
  let consecutiveFailures = 0;
  let lastError;
  while (Date.now() - start < timeoutMs) {
    let t;
    try {
      t = await api(AUTONOMOUS, 'GET', `/api/v1/subagents/tasks/${taskId}`);
      consecutiveFailures = 0;
      lastError = undefined;
    } catch (error) {
      consecutiveFailures++;
      lastError = error;
      if (consecutiveFailures === 1 || consecutiveFailures % 5 === 0) {
        progress(`⚠ poll ${taskId} falló (${consecutiveFailures}): ${error.message}`);
      }
      await new Promise(r => setTimeout(r, 2000));
      continue;
    }
    if (t.status === 'completed' || t.status === 'failed') return t;
    await new Promise(r => setTimeout(r, 2000));
  }
  die(`timeout esperando task ${taskId}${lastError ? `; último error: ${lastError.message}` : ''}`);
}

function printResult(r) {
  if (JSON_MODE) {
    emit({ ok: !(r.success === false || r.error), ...r });
    return;
  }
  if (r.success === false || r.error) {
    console.log(`✗ success=false error=${r.error || 'unknown'}`);
  } else {
    console.log(`✓ success=true agent=${r.agent_name || '?'} time=${r.execution_time_ms ?? '?'}ms`);
  }
  if (r.result !== undefined) {
    const s = JSON.stringify(r.result, null, 2);
    console.log(s.length > 6000 ? s.slice(0, 6000) + '\n…(truncado)' : s);
  }
}

async function cmdExecute(opts) {
  const agent = opts.__agent;
  const type = opts.__type;
  const parameters = {};
  for (const [k, v] of Object.entries(opts)) {
    if (!k.startsWith('__')) parameters[k] = v;
  }
  const body = {
    task_type: type || 'execute',
    parameters,
    background: !!opts.__background,
  };
  if (agent) body.agent_name = agent;
  const r = await api(AUTONOMOUS, 'POST', '/api/v1/subagents/execute', body);
  if (r.task_id && r.status === 'running') {
    progress(`… task ${r.task_id} corriendo — polling…`);
    const t = await pollTask(r.task_id);
    printResult(t.response || t);
    return;
  }
  printResult(r);
}

async function cmdGoal(opts) {
  const goal = opts.__positional?.join(' ').trim();
  if (!goal) die('uso: byebut goal "<goal>" [--domain D] [--opportunity ID] [--plan-only]');

  const stepParameters = Object.fromEntries(
    Object.entries(opts).filter(([key]) => !key.startsWith('__'))
  );
  const body = {
    goal,
    auto_execute: !opts.__plan_only,
    background: !!opts.__background,
  };
  if (opts.__domain) body.domain = opts.__domain;
  if (opts.__opportunity) body.opportunity_id = opts.__opportunity;
  if (Object.keys(stepParameters).length) body.step_parameters = stepParameters;

  const r = await api(AUTONOMOUS, 'POST', '/api/v1/subagents/goal', body);
  if (r.task_id && r.status === 'running') {
    progress(`… goal task ${r.task_id} corriendo — polling…`);
    const t = await pollTask(r.task_id, 30 * 60_000);
    printResult(t.response || t);
    return;
  }
  printResult(r);
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.log(`byebut — CLI headless ByeBut
  agents | contracts | health
  execute --agent X --type T [--param k=v]... [--background]
    goal "<goal>" [--domain D] [--opportunity ID] [--plan-only] [--background]
    task <task_id>
  mission <name> [--background] [--auto-execute]
  workflow <file.json> [--background]
  pipeline --steps '<json>' [--background]
  pack <validate|install|list|info> [arg]
  -p "<task>" [--agent X] [--type T]`);
    return;
  }
  const [cmd, ...rest] = args;

  // shorthand -p "task"
  if (cmd === '-p' || cmd === '--prompt') {
    const opts = parseKV(rest);
    const positional = opts.__positional?.[0];
    if (!positional) die('falta prompt: byebut -p "<task>"');
    await cmdExecute({ ...opts, query: positional, __type: opts.__type || 'execute' });
    return;
  }

  switch (cmd) {
    case 'agents': {
      const r = await api(AUTONOMOUS, 'GET', '/api/v1/subagents/agents');
      emit(r);
      break;
    }
    case 'contracts': {
      const r = await api(AUTONOMOUS, 'GET', '/api/v1/subagents/contracts');
      emit(r);
      break;
    }
    case 'goal': {
      const opts = parseKV(rest);
      await cmdGoal(opts);
      break;
    }
    case 'task': {
      const taskId = rest[0];
      if (!taskId) die('uso: byebut task <task_id>');
      const task = await pollTask(taskId, 30 * 60_000);
      if (task.status === 'failed') {
        printResult(task.response || { success: false, error: 'task failed' });
      } else {
        printResult(task.response || task);
      }
      break;
    }
    case 'health': {
      const results = [];
      for (const [name, base] of [['autonomous', AUTONOMOUS], ['prediction', PREDICTION]]) {
        try {
          const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
          const j = await r.json();
          results.push({ name, url: base, up: true, status: j.status, subagents_count: j.subagents_count ?? null });
          if (!JSON_MODE) console.log(`${name} :${new URL(base).port} → ${j.status} (${j.subagents_count ?? '-'} agentes)`);
        } catch (e) {
          results.push({ name, url: base, up: false, error: e.message });
          if (!JSON_MODE) console.log(`${name} :${new URL(base).port} → DOWN (${e.message})`);
        }
      }
      if (JSON_MODE) emit({ ok: results.every(r => r.up), services: results });
      break;
    }
    case 'execute': {
      const opts = parseKV(rest);
      await cmdExecute(opts);
      break;
    }
    case 'mission': {
      const [name, ...more] = rest;
      if (!name) die('uso: byebut mission <name>');
      const opts = parseKV(more);
      const body = { auto_execute: opts.__auto_execute !== false };
      if (opts.__background) body.background = true;
      const r = await api(AUTONOMOUS, 'POST', `/api/v1/subagents/mission/${name}`, body);
      if (r.task_id && r.status === 'running') {
        progress(`… mission task ${r.task_id} corriendo — polling…`);
        const t = await pollTask(r.task_id);
        printResult(t.response || t);
      } else printResult(r);
      break;
    }
    case 'workflow': {
      const [file, ...more] = rest;
      if (!file) die('uso: byebut workflow <file.json>');
      const spec = JSON.parse(readFileSync(file, 'utf8'));
      const opts = parseKV(more);
      spec.background = !!opts.__background;
      const r = await api(AUTONOMOUS, 'POST', '/api/v1/subagents/workflow', spec);
      if (r.task_id && r.status === 'running') {
        progress(`… workflow task ${r.task_id} corriendo — polling…`);
        const t = await pollTask(r.task_id);
        printResult(t.response || t);
      } else printResult(r);
      break;
    }
    case 'pipeline': {
      const opts = parseKV(rest);
      const stepsJson = opts.__positional?.[0] || opts.steps;
      if (!stepsJson) die('uso: byebut pipeline --steps \'<json array>\'');
      const body = { steps: JSON.parse(stepsJson), background: !!opts.__background };
      const r = await api(AUTONOMOUS, 'POST', '/api/v1/subagents/pipeline', body);
      if (r.task_id && r.status === 'running') {
        progress(`… pipeline task ${r.task_id} corriendo — polling…`);
        const t = await pollTask(r.task_id);
        printResult(t.response || t);
      } else printResult(r);
      break;
    }
    case 'pack': {
      const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'packs', 'pack.mjs'), ...rest], { stdio: 'inherit' });
      process.exit(r.status ?? 0);
      break;
    }
    default:
      die(`comando desconocido: ${cmd}`);
  }
}

main().catch(e => die(e.message));
