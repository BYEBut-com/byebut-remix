#!/usr/bin/env node
/**
 * swarm.mjs — CLI canónico para hablar con el swarm (rust-autonomous-sidecar).
 *
 * Elimina el boilerplate frágil de curl en Windows: JSON con Unicode,
 * headers x-sidecar-key / x-agent-vc y polling de tasks quedan encapsulados.
 *
 * Uso:
 *   node scripts/swarm/swarm.mjs goal "<objetivo>" [--domain X] [--background] [--task-id ID] [--wait] [--auto-execute] [--retry-on-restart N]
 *   node scripts/swarm/swarm.mjs execute <AgentName> '<json params>' [--task-id ID] [--wait]
 *   node scripts/swarm/swarm.mjs pipeline --file <mission.json> [--wait] [--background] [--stop-on-failure]
 *       POST /api/v1/subagents/pipeline — steps EXPLÍCITOS y deterministas:
 *       {"task_id"?, "stop_on_failure"?, "steps":[{"agent_name","task_type"?,
 *        "parameters"?,"depends_on"?,"context_from_results"?}]}
 *       Sin planner LLM: es la vía confiable para misiones que tocan
 *       archivos (ver docs/SWARM_MISSIONS.md). depends_on = índices de
 *       steps anteriores; context_from_results inyecta resultados
 *       previos en task.context del step.
 *   node scripts/swarm/swarm.mjs task <task_id>           # estado una vez
 *   node scripts/swarm/swarm.mjs watch <task_id> [--interval 15] [--timeout 3600]
 *   node scripts/swarm/swarm.mjs git <op> [args...]       # GitAgent del swarm
 *       ops lectura: status diff log show fetch branch_list remote stash_list
 *       ops mutantes (exigen --yes): add commit push pull branch checkout switch stash restore
 *       commit: -m "mensaje" [-- paths...] (paths → add previo automático)
 *      Ej: swarm.mjs git status | git commit -m "fix: x" --yes | git commit -m "x" --yes -- src/a.ts
 *
 * Env:
 *   SWARM_URL   (default http://127.0.0.1:9084 — slot activo)
 *   SIDECAR_API_KEY / BYEBUT_AGENT_VC  (leídos de .env si faltan)
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function envFromFile(key) {
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
    // .env es CRLF y puede tener la misma key dos veces (vacía + real):
    // `(.*)` no matchea `\r`, así que se busca la primera ocurrencia NO vacía.
    const re = new RegExp(`^${key}=(.*)\\r?$`, 'gm');
    let m;
    while ((m = re.exec(env)) !== null) {
      const raw = m[1].trim().replace(/^["']|["']$/g, '');
      if (raw) return raw;
    }
    return undefined;
  } catch { return undefined; }
}

// Slot activo: lo escribe rebuild-sidecar.mjs en cada flip blue-green
// (.local-runtime/subagent-active.json). Sin esto el CLI quedaba pegado
// al puerto del flip anterior y las tasks caían en el slot silent.
function activeSidecarUrl() {
  try {
    const j = JSON.parse(readFileSync(resolve(ROOT, '.local-runtime/subagent-active.json'), 'utf8'));
    const url = j?.active?.['rust-autonomous-sidecar'];
    if (typeof url === 'string' && url) return url;
  } catch { /* sin marker: fallback */ }
  return 'http://127.0.0.1:9084';
}
const BASE = (process.env.SWARM_URL || activeSidecarUrl()).replace(/\/$/, '');
const KEY = process.env.SIDECAR_API_KEY || envFromFile('SIDECAR_API_KEY');
const VC = process.env.BYEBUT_AGENT_VC || envFromFile('BYEBUT_AGENT_VC');

if (!KEY || !VC) {
  console.error('Falta SIDECAR_API_KEY o BYEBUT_AGENT_VC (env o .env).');
  process.exit(2);
}

const headers = {
  'content-type': 'application/json; charset=utf-8',
  'x-sidecar-key': KEY,
  'x-agent-vc': VC,
};

async function api(method, path, body) {
  const res = await signedFetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 400)}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (flag) => process.argv.includes(flag);

function print(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

async function taskStatus(id) {
  const j = await api('GET', `/api/v1/subagents/tasks/${id}`);
  const r = j.response || {};
  return {
    task_id: id,
    status: j.status || r.status || 'unknown',
    success: r.success ?? j.success,
    error: r.error || j.error || null,
    result: r.result || null,
    elapsed_ms: r.execution_time_ms ?? null,
  };
}

const TERMINAL = new Set(['completed', 'failed', 'success', 'error', 'done', 'cancelled', 'interrupted']);
const RESTART_RE = /interrumpida por restart|interrupted_by_restart|restart del sidecar/i;

function isRestartKill(t) {
  return RESTART_RE.test(String(t?.error ?? '')) || RESTART_RE.test(String(t?.status ?? ''));
}

async function watch(id, intervalSecs = 15, timeoutSecs = 3600) {
  const deadline = Date.now() + timeoutSecs * 1000;
  for (;;) {
    const t = await taskStatus(id);
    const status = String(t.status).toLowerCase();
    const done = TERMINAL.has(status) || t.success === true || t.success === false;
    console.log(`[${new Date().toISOString()}] ${id} → ${status}${t.error ? ` (${t.error})` : ''}`);
    if (done) { print(t); return t; }
    if (Date.now() > deadline) { console.error('timeout de watch'); process.exit(3); }
    await new Promise((r) => setTimeout(r, intervalSecs * 1000));
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);

  if (cmd === 'goal') {
    // --file path: lee el goal desde .txt o .json {"goal": "..."} —
    // evita problemas de encoding/quoting en shells de Windows.
    const fileArg = arg('--file');
    let goalText = rest.find((a) => !a.startsWith('--'));
    let fileBody = null;
    if (fileArg) {
      const raw = readFileSync(resolve(process.cwd(), fileArg), 'utf8');
      try {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object' && (p.goal || p.goal_text)) {
          fileBody = p; // payload completo: goal + domain + task_id + flags
          goalText = p.goal ?? p.goal_text;
        } else {
          goalText = raw;
        }
      } catch { goalText = raw; }
    }
    if (!goalText) { console.error('uso: swarm.mjs goal "<texto>" | --file <path> [--domain X] [--background] [--auto-execute] [--task-id ID] [--wait] [--retry-on-restart N]'); process.exit(2); }
    const body = {
      ...(fileBody ?? {}),
      goal: goalText,
      domain: arg('--domain') ?? fileBody?.domain,
      auto_execute: has('--auto-execute') || fileBody?.auto_execute === true,
      task_id: arg('--task-id') ?? fileBody?.task_id,
      background: has('--background') || has('--wait') || fileBody?.background === true,
    };
    for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
    const j = await api('POST', '/api/v1/subagents/goal', body);
    print(j);
    let id = j.task_id || j.goal_id || arg('--task-id');
    if (id && (has('--wait') || has('--background'))) {
      console.log(`\n[swarm] task_id=${id} — ${has('--wait') ? 'esperando resultado' : 'corré `npm run swarm:watch -- ' + id + '` para seguirlo'}`);
      if (has('--wait')) {
        // --retry-on-restart N: si el sidecar se reinicia a mitad del goal
        // (blue-green flip, crash, auto-remediate), re-envía el MISMO goal
        // hasta N veces con task_id nuevo. Opt-in: re-ejecutar un goal
        // puede duplicar trabajo parcial, así que no es default.
        const maxRetries = has('--retry-on-restart') ? Number(arg('--retry-on-restart') || 2) : 0;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          const t = await watch(id, Number(arg('--interval') || 15), Number(arg('--timeout') || 3600));
          if (!isRestartKill(t) || attempt === maxRetries) return;
          const base = arg('--task-id') || id;
          body.task_id = `${base}-r${attempt + 1}`;
          console.log(`[swarm] goal interrumpido por restart — reintentando como ${body.task_id} (${attempt + 1}/${maxRetries})`);
          const j2 = await api('POST', '/api/v1/subagents/goal', body);
          id = j2.task_id || j2.goal_id || body.task_id;
          print(j2);
        }
      }
    }
    return;
  }

  if (cmd === 'execute') {
    const agent = rest[0];
    const paramsRaw = rest[1];
    if (!agent || paramsRaw === undefined) { console.error('uso: swarm.mjs execute <AgentName> \'<json>\' [--task-id ID] [--wait]'); process.exit(2); }
    let parameters;
    try { parameters = JSON.parse(paramsRaw); }
    catch { parameters = { brief: paramsRaw }; }
    const body = { agent_name: agent, parameters, task_id: arg('--task-id'), task_type: arg('--task-type'), background: has('--wait') || has('--background') };
    if (!body.task_id) delete body.task_id;
    if (!body.task_type) delete body.task_type;
    const j = await api('POST', '/api/v1/subagents/execute', body);
    print(j);
    const id = j.task_id || arg('--task-id');
    if (id && has('--wait')) await watch(id, Number(arg('--interval') || 10), Number(arg('--timeout') || 1800));
    return;
  }

  if (cmd === 'git') {
    // GitAgent: todas las mutaciones de git pasan por el swarm (allowlist
    // de ops + confirm=true). --yes es el consentimiento explícito del
    // caller; sin él las ops mutantes se rechazan (igual que el gate del
    // agente: commit/push/add/checkout/... exigen confirm).
    const GIT_READ_OPS = new Set(['status', 'diff', 'log', 'show', 'fetch', 'branch_list', 'remote', 'stash_list']);
    const GIT_WRITE_OPS = new Set(['add', 'commit', 'push', 'pull', 'branch', 'checkout', 'switch', 'stash', 'restore']);
    const op = rest[0];
    if (!op) { console.error('uso: swarm.mjs git <op> [args...] — ver header del script'); process.exit(2); }
    if (!GIT_READ_OPS.has(op) && !GIT_WRITE_OPS.has(op)) {
      console.error(`op '${op}' no permitida — válidas: ${[...GIT_READ_OPS, ...GIT_WRITE_OPS].join(', ')}`);
      process.exit(2);
    }

    // Parseo de args: -m "msg", --flag, posicionales → parameters.args.
    const positional = [];
    let message;
    for (let i = 1; i < rest.length; i++) {
      const a = rest[i];
      if (a === '-m' || a === '--message') { message = rest[++i]; }
      else if (a === '--staged') { /* flag diff */ }
      else if (a === '--yes') { /* confirm, manejado abajo */ }
      else if (a === '--task-type' || a === '--limit') { i++; /* flag con valor: lo consume arg() */ }
      else if (a === '--') { positional.push(...rest.slice(i + 1)); break; }
      else if (a.startsWith('--')) { /* flag booleano ignorado */ }
      else positional.push(a);
    }
    const parameters = { op };
    if (positional.length) parameters.args = positional;
    if (message) parameters.message = message;
    if (op === 'diff' && rest.includes('--staged')) parameters.staged = true;
    const lim = arg('--limit');
    if (lim) parameters.limit = Number(lim);

    // Nervio gate: GitAgent es workspace_write → todo intent sin paths
    // declarados es fail-closed. Declaramos la intención real de cada op:
    // - lectura pura → "read" (no exige write_paths)
    // - muta solo .git (refs/remoto, no el árbol) → "write" + write_paths
    //   [".git/"]: la médula exige paths en ops mutantes y "none" se ignora
    //   para ellas (push/branch fallaban con "write_intent sin paths").
    // - muta el working tree → "write" + write_paths (paths del caller o ".")
    const GIT_GIT_ONLY_OPS = new Set(['push', 'branch']);
    if (GIT_READ_OPS.has(op)) {
      parameters.nervio_intent = 'read';
    } else if (GIT_GIT_ONLY_OPS.has(op)) {
      parameters.nervio_intent = 'write';
      parameters.write_paths = ['.git/'];
    } else {
      parameters.nervio_intent = 'write';
      parameters.write_paths = positional.length ? positional : ['.'];
    }

    const runGit = async (gitOp, params) => {
      const body = { agent_name: 'GitAgent', parameters: { op: gitOp, ...params }, background: false };
      // task_type canónico del contrato GitAgent (git_status, git_commit…):
      // la familia "git" tiene su propia celda de grado en silicon — sin
      // esto las ops caen en la familia default ("workflow") y un grado C
      // ahí bloquea ops que la celda git permite. --task-type pisa.
      const tt = arg('--task-type') || `git_${['branch_list', 'checkout', 'switch'].includes(gitOp) ? 'branch' : gitOp}`;
      body.task_type = tt;
      const j = await api('POST', '/api/v1/subagents/execute', body);
      const r = j.result || j.response?.result || {};
      return { op: gitOp, exit_code: r.exit_code, argv: r.argv, output: r.output_tail || r.stdout_tail || r.output, duration_ms: r.duration_ms, raw: j };
    };

    if (GIT_READ_OPS.has(op)) {
      print(await runGit(op, parameters));
      return;
    }

    // Ops mutantes: --yes obligatorio (doble gate: CLI + agente).
    if (!has('--yes')) {
      console.error(`op '${op}' es mutante — reintentá con --yes para confirmar (parameters.confirm=true)`);
      process.exit(2);
    }
    parameters.confirm = true;

    // commit con paths → stage explícito primero (git commit no toma paths).
    if (op === 'commit' && positional.length) {
      const addRes = await runGit('add', {
        args: positional,
        confirm: true,
        nervio_intent: 'write',
        write_paths: positional,
      });
      print(addRes);
      if (addRes.exit_code !== 0) { console.error('[swarm] add falló — no se commitea'); process.exitCode = 1; return; }
      delete parameters.args;
    }
    print(await runGit(op, parameters));
    return;
  }

  if (cmd === 'pipeline') {
    const fileArg = arg('--file');
    if (!fileArg) { console.error('uso: swarm.mjs pipeline --file <mission.json> [--wait] [--background] [--stop-on-failure]'); process.exit(2); }
    const mission = JSON.parse(readFileSync(resolve(process.cwd(), fileArg), 'utf8'));
    if (!Array.isArray(mission.steps) || mission.steps.length === 0) {
      console.error('mission.json debe tener "steps" no vacío');
      process.exit(2);
    }
    const body = {
      task_id: mission.task_id ?? arg('--task-id'),
      stop_on_failure: has('--stop-on-failure') || mission.stop_on_failure === true,
      background: has('--background') || has('--wait') || mission.background === true,
      steps: mission.steps,
    };
    for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
    const j = await api('POST', '/api/v1/subagents/pipeline', body);
    print(j);
    const id = j.task_id || body.task_id;
    if (id && (has('--wait') || has('--background'))) {
      console.log(`\n[swarm] task_id=${id} — ${has('--wait') ? 'esperando resultado' : 'corré `npm run swarm:watch -- ' + id + '` para seguirlo'}`);
      if (has('--wait')) await watch(id, Number(arg('--interval') || 15), Number(arg('--timeout') || 3600));
    }
    return;
  }

  if (cmd === 'task') {
    const id = rest[0];
    if (!id) { console.error('uso: swarm.mjs task <task_id>'); process.exit(2); }
    print(await taskStatus(id));
    return;
  }

  if (cmd === 'watch') {
    const id = rest[0];
    if (!id) { console.error('uso: swarm.mjs watch <task_id> [--interval N] [--timeout N]'); process.exit(2); }
    await watch(id, Number(arg('--interval') || 15), Number(arg('--timeout') || 3600));
    return;
  }

  console.error('comandos: goal | execute | pipeline | task | watch — ver header del script');
  process.exit(2);
}

main().catch((e) => { console.error(`[swarm] ${e.message}`); process.exitCode = 1; });
