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
 *   node scripts/swarm/swarm.mjs task <task_id>           # estado una vez
 *   node scripts/swarm/swarm.mjs watch <task_id> [--interval 15] [--timeout 3600]
 *
 * Env:
 *   SWARM_URL   (default http://127.0.0.1:9084 — slot activo)
 *   SIDECAR_API_KEY / BYEBUT_AGENT_VC  (leídos de .env si faltan)
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function envFromFile(key) {
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
    const m = env.match(new RegExp(`^${key}=(.*)$`, 'm'));
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : undefined;
  } catch { return undefined; }
}

const BASE = (process.env.SWARM_URL || 'http://127.0.0.1:9084').replace(/\/$/, '');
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
  const res = await fetch(`${BASE}${path}`, {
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
    const body = { agent_name: agent, parameters, task_id: arg('--task-id'), background: has('--wait') || has('--background') };
    if (!body.task_id) delete body.task_id;
    const j = await api('POST', '/api/v1/subagents/execute', body);
    print(j);
    const id = j.task_id || arg('--task-id');
    if (id && has('--wait')) await watch(id, Number(arg('--interval') || 10), Number(arg('--timeout') || 1800));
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

  console.error('comandos: goal | execute | task | watch — ver header del script');
  process.exit(2);
}

main().catch((e) => { console.error(`[swarm] ${e.message}`); process.exit(1); });
