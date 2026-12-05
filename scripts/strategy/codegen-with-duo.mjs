#!/usr/bin/env node
// CodeGenerationAgent con verificación proposer↔verifier via Duo Engine.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAIR_TASK_TYPE = 'duo_code_verification';
const POLL_INTERVAL_MS = 5000;
const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

function withinRoot(fullPath) {
  const relative = path.relative(ROOT, fullPath);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

export function parseArgs(args = process.argv.slice(2)) {
  const options = {
    instructionFile: null,
    allowed: [],
    mode: 'Create',
    taskId: `codegen-duo-${Date.now()}`,
    timeoutSeconds: 1800,
    help: false,
  };
  const valued = new Map([
    ['--instruction-file', 'instructionFile'],
    ['--allowed', 'allowed'],
    ['--mode', 'mode'],
    ['--task', 'taskId'],
    ['--timeout', 'timeoutSeconds'],
  ]);

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--help') {
      options.help = true;
      continue;
    }
    const key = valued.get(arg);
    if (!key) throw new Error(`Opción desconocida: ${arg}`);
    const value = args[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`Falta valor para ${arg}`);
    options[key] = value;
    i += 1;
  }

  if (options.help) return options;

  options.allowed = Array.isArray(options.allowed)
    ? options.allowed
    : options.allowed
        .split(',')
        .map((file) => file.trim())
        .filter(Boolean);
  options.timeoutSeconds = Number.parseInt(options.timeoutSeconds, 10);
  if (!options.instructionFile) throw new Error('--instruction-file es obligatorio');
  if (options.allowed.length === 0) throw new Error('--allowed debe incluir al menos un archivo');
  if (!['Create', 'Overwrite'].includes(options.mode)) {
    throw new Error('--mode debe ser Create u Overwrite');
  }
  if (
    !Number.isInteger(options.timeoutSeconds) ||
    options.timeoutSeconds < 1 ||
    options.timeoutSeconds > 86_400
  ) {
    throw new Error('--timeout debe estar entre 1 y 86400 segundos');
  }
  if (!/^[A-Za-z0-9._-]+$/.test(options.taskId)) {
    throw new Error('--task solo puede contener letras, números, punto, guion y guion bajo');
  }

  const instructionPath = path.resolve(ROOT, options.instructionFile);
  if (!withinRoot(instructionPath) || !existsSync(instructionPath)) {
    throw new Error('--instruction-file debe existir dentro del workspace');
  }
  for (const file of options.allowed) {
    const fullPath = path.resolve(ROOT, file);
    if (path.isAbsolute(file) || !withinRoot(fullPath)) {
      throw new Error(`Ruta fuera del workspace o inválida en --allowed: ${file}`);
    }
  }
  options.allowed = [...new Set(options.allowed)];
  options.instructionPath = instructionPath;
  return options;
}

export function buildRequest(options, instruction) {
  return {
    task_id: options.taskId,
    task_type: PAIR_TASK_TYPE,
    required_capability: 'local_code_generation',
    background: true,
    parameters: {
      instruction,
      allowed_files: options.allowed.map((file) => ({ path: file, mode: options.mode })),
      language: 'javascript',
      natural_language: 'es',
    },
  };
}

export function isApproved(record) {
  const response = record.response ?? record;
  const result = response.result ?? record.result ?? {};
  return (
    String(record.status || '').toLowerCase() === 'completed' &&
    response.success === true &&
    result.converged === true &&
    result.final_verdict === 'approve'
  );
}

function parseJson(response, label) {
  return response.text().then((text) => {
    try {
      return text ? JSON.parse(text) : {};
    } catch (error) {
      throw new Error(`${label}: respuesta JSON inválida (${error.message})`);
    }
  });
}

async function main() {
  const options = parseArgs();
  if (options.help) {
    console.log(
      'Uso: node scripts/strategy/codegen-with-duo.mjs --instruction-file <f> --allowed <p1,p2> [--mode Create|Overwrite] [--task id] [--timeout segundos]'
    );
    return;
  }

  const instruction = readFileSync(options.instructionPath, 'utf8').trim();
  const base = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
  const key = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
  const vc = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
  const headers = {
    'Content-Type': 'application/json',
    'X-Sidecar-Key': key,
    'x-agent-vc': vc,
  };
  const post = await fetch(`${base}/api/v1/subagents/duo`, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildRequest(options, instruction)),
  });
  const initial = await parseJson(post, 'Duo dispatch');
  if (!post.ok) {
    throw new Error(`Duo dispatch HTTP ${post.status}: ${JSON.stringify(initial)}`);
  }

  const taskId = initial.task_id || options.taskId;
  console.log(`dispatched task=${taskId} task_type=${PAIR_TASK_TYPE} http=${post.status}`);
  const deadline = Date.now() + options.timeoutSeconds * 1000;
  let record = initial;
  let lastStatus = '';

  while (true) {
    const status = String(record.status || '').toLowerCase();
    if (TERMINAL_STATUSES.has(status)) break;
    if (Date.now() >= deadline) throw new Error(`TIMEOUT esperando duo task=${taskId}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    const response = await fetch(`${base}/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`, {
      headers,
    });
    record = await parseJson(response, 'Duo poll');
    if (!response.ok) {
      throw new Error(`Duo poll HTTP ${response.status}: ${JSON.stringify(record)}`);
    }
    const nextStatus = String(record.status || '?').toLowerCase();
    if (nextStatus !== lastStatus) {
      console.log(`status=${nextStatus}`);
      lastStatus = nextStatus;
    }
  }

  const response = record.response ?? record;
  const result = response.result ?? record.result ?? {};
  console.log(
    `final status=${record.status} converged=${result.converged === true} final_verdict=${result.final_verdict || 'missing'}`
  );
  console.log(`trace_path=${result.trace_path || 'unavailable'}`);
  if (!isApproved(record)) {
    console.error(
      `Duo no aprobado: ${response.error || result.error || JSON.stringify(result).slice(0, 800)}`
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
