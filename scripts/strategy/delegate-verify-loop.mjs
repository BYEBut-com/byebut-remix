#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';
import { compressSpec } from './compress-spec.mjs';
import { withNervioWrite } from '../nervio/emit-intent.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOT_REAL = realpathSync(ROOT);
const DOT_ENV = path.join(ROOT, '.env');
if (existsSync(DOT_ENV)) process.loadEnvFile(DOT_ENV);

const SIDECAR_URL = (process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084').replace(/\/+$/, '');
const MAX_INSTRUCTION_BYTES = 2048;
const TERMINAL_STATUSES = new Set(['completed', 'complete', 'done', 'success', 'failed', 'error', 'cancelled']);

function resolveWorkspacePath(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} debe ser una ruta no vacía`);
  }
  const absolute = path.resolve(ROOT, value);
  const relative = path.relative(ROOT, absolute);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`${label} debe permanecer dentro del workspace`);
  }
  return absolute;
}

function validateEvidenceFiles(files) {
  const normalized = [];
  const seen = new Set();
  for (const file of files) {
    const absolute = resolveWorkspacePath(file, '--evidence-files');
    if (!existsSync(absolute)) throw new Error(`No existe evidence_file: ${file}`);
    const realFile = realpathSync(absolute);
    if (!isWithin(ROOT_REAL, realFile) || !statSync(realFile).isFile()) {
      throw new Error(`evidence_file debe ser archivo dentro del workspace: ${file}`);
    }
    const relative = path.relative(ROOT, realFile);
    const key = relative.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(relative);
  }
  if (normalized.length > 8) throw new Error('Se admiten como máximo 8 evidence_files');
  return normalized;
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function validateAllowedFiles(parameters, agentName, errors) {
  const files = parameters.allowed_files;
  if (agentName === 'CodeGenerationAgent' && (!Array.isArray(files) || files.length === 0)) {
    errors.push('CodeGenerationAgent requiere allowed_files para limitar la escritura');
    return;
  }
  if (files === undefined) return;
  if (!Array.isArray(files)) {
    errors.push('allowed_files debe ser un array');
    return;
  }
  for (const entry of files) {
    const filePath = typeof entry === 'string' ? entry : entry?.path;
    try {
      resolveWorkspacePath(filePath, 'allowed_files.path');
    } catch (error) {
      errors.push(error.message);
    }
  }
}

export function checkContractRequest(contractResponse, request) {
  const contracts = Array.isArray(contractResponse) ? contractResponse : contractResponse?.contracts;
  const agentName = request?.agent_name;
  const contract = Array.isArray(contracts)
    ? contracts.find((entry) => entry?.agent === agentName || entry?.name === agentName)
    : undefined;
  const errors = [];
  const checks = {
    task_type: 'unverified',
    write_scope: 'unverified',
    input_schema: 'unverified',
    env_vars: 'available',
  };

  if (!contract) {
    errors.push(`No existe contrato verificable para ${String(agentName)}`);
    return { ok: false, checks, errors };
  }

  if (!Array.isArray(contract.task_types)) {
    errors.push(`El contrato de ${agentName} no publica task_types verificables`);
  } else if (!contract.task_types.includes(request.task_type)) {
    errors.push(`${agentName} no declara task_type=${request.task_type}`);
  } else {
    checks.task_type = 'verified';
  }

  const parameters = request.parameters && typeof request.parameters === 'object'
    && !Array.isArray(request.parameters) ? request.parameters : {};
  if (contract.write_scope === 'workspace_write') {
    checks.write_scope = 'verified';
    validateAllowedFiles(parameters, agentName, errors);
  } else if (contract.write_scope === 'read_only') {
    checks.write_scope = 'verified';
    if (Array.isArray(parameters.allowed_files) && parameters.allowed_files.length > 0) {
      errors.push(`${agentName} es read_only y no puede recibir allowed_files`);
    }
  } else {
    errors.push(`El contrato de ${agentName} no publica un write_scope verificable`);
  }

  if (Array.isArray(contract.parameter_fields)) {
    const unknownFields = Object.keys(parameters).filter((field) => !contract.parameter_fields.includes(field));
    if (unknownFields.length > 0) {
      errors.push(`Parámetros no declarados por ${agentName}: ${unknownFields.join(', ')}`);
    } else {
      checks.input_schema = 'verified';
    }
  }

  const requiredEnvVars = request.required_env_vars;
  if (Array.isArray(requiredEnvVars) && requiredEnvVars.length > 0) {
    if (!Array.isArray(contract.env_vars)) {
      checks.env_vars = 'unverified';
      errors.push(`El contrato de ${agentName} no publica env_vars verificables`);
    } else {
      const missing = requiredEnvVars.filter((name) =>
        !contract.env_vars.includes(name) || !process.env[name]);
      if (missing.length > 0) {
        checks.env_vars = 'unavailable';
        errors.push(`Variables de entorno requeridas no verificadas: ${missing.join(', ')}`);
      } else {
        checks.env_vars = 'verified';
      }
    }
  }

  return { ok: errors.length === 0, checks, errors };
}

function truncateUtf8(value, maxBytes) {
  const buffer = Buffer.from(String(value), 'utf8');
  if (buffer.byteLength <= maxBytes) return buffer.toString('utf8');
  const marker = '…';
  let end = Math.max(0, maxBytes - Buffer.byteLength(marker));
  while (end > 0 && end < buffer.byteLength && (buffer[end] & 0xc0) === 0x80) end -= 1;
  return `${buffer.subarray(0, end).toString('utf8')}${marker}`;
}

export function repairInstruction(verificationDetails, originalGoal) {
  const prefix = 'REPARACIÓN DELEGADA\nObjetivo original: ';
  const middle = '\n\nFalló la verificación:\n';
  const suffix = '\n\nCorregí el problema dentro de los archivos autorizados y preservá el objetivo original.';
  const fixedBytes = Buffer.byteLength(prefix + middle + suffix, 'utf8');
  const contentBudget = MAX_INSTRUCTION_BYTES - fixedBytes;
  const goalBudget = Math.min(1024, Math.floor(contentBudget * 0.55));
  const errorsBudget = contentBudget - goalBudget;
  const errors = Array.isArray(verificationDetails)
    ? verificationDetails.join('\n')
    : String(verificationDetails ?? 'La verificación no pasó.');
  return `${prefix}${truncateUtf8(originalGoal, goalBudget)}${middle}${truncateUtf8(errors, errorsBudget)}${suffix}`;
}

function authHeaders() {
  const apiKey = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY;
  const agentVc = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL;
  if (!apiKey) throw new Error('Falta SIDECAR_API_KEY/BYEBUT_SIDECAR_KEY para autenticar con el sidecar');
  if (!agentVc) throw new Error('Falta BYEBUT_AGENT_VC/BYEBUT_AGENT_VC_INTERNAL para autenticar con el sidecar');
  return {
    'Content-Type': 'application/json',
    'X-Sidecar-Key': apiKey,
    'x-agent-vc': agentVc,
  };
}

async function requestJson(route, { method = 'GET', body } = {}) {
  const response = await fetch(`${SIDECAR_URL}${route}`, {
    method,
    headers: authHeaders(),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new Error(`${method} ${route} devolvió JSON inválido (HTTP ${response.status}): ${error.message}`);
    }
  }
  return { ok: response.ok, status: response.status, data };
}

function parseCliArgs(args = process.argv.slice(2)) {
  const { values } = parseArgs({
    args,
    options: {
      'instruction-file': { type: 'string' },
      allowed: { type: 'string' },
      'allowed-files': { type: 'string' },
      'evidence-files': { type: 'string' },
      rounds: { type: 'string' },
      'max-rounds': { type: 'string', default: '3' },
      'task-prefix': { type: 'string' },
      timeout: { type: 'string', default: '600' },
      mode: { type: 'string', default: 'Create' },
      'required-capability': { type: 'string', default: 'local_code_generation' },
      help: { type: 'boolean', default: false },
    },
  });

  if (values.help) return null;
  const instructionFile = values['instruction-file'];
  const allowedValue = values.allowed ?? values['allowed-files'];
  const allowedFiles = (allowedValue || '').split(',').map((file) => file.trim()).filter(Boolean);
  const evidenceFiles = (values['evidence-files'] || '')
    .split(',').map((file) => file.trim()).filter(Boolean);
  const rounds = Number(values.rounds ?? values['max-rounds']);
  const timeoutSeconds = Number(values.timeout);
  const mode = values.mode;

  if (!instructionFile || allowedFiles.length === 0) {
    throw new Error('Se requieren --instruction-file y --allowed con al menos una ruta');
  }
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 3) {
    throw new Error('--rounds debe ser un entero entre 1 y 3');
  }
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0) {
    throw new Error('--timeout debe ser un número positivo');
  }
  if (!['Create', 'Overwrite'].includes(mode)) {
    throw new Error('--mode debe ser Create u Overwrite');
  }

  return {
    instructionFile: resolveWorkspacePath(instructionFile, '--instruction-file'),
    allowedFiles: allowedFiles.map((file) => {
      resolveWorkspacePath(file, '--allowed');
      return file;
    }),
    evidenceFiles,
    rounds,
    timeoutMs: timeoutSeconds * 1000,
    taskPrefix: values['task-prefix'] || `delegate-verify-${Date.now()}`,
    mode,
    requiredCapability: values['required-capability'],
  };
}

function verifyFiles(files, allowedFiles) {
  const errors = [];
  const methods = [];
  const writtenFiles = [];
  if (!Array.isArray(files) || files.length === 0) {
    return {
      ok: false,
      errors: ['La tarea no informó files_written para verificar'],
      methods,
      files: writtenFiles,
    };
  }

  const allowedPaths = allowedFiles.map((file) => resolveWorkspacePath(file, 'allowed_files'));
  const allowedRealPaths = allowedPaths
    .filter((file) => existsSync(file))
    .map((file) => realpathSync(file))
    .filter((file) => isWithin(ROOT_REAL, file));
  for (const reportedFile of files) {
    let absolute;
    try {
      if (typeof reportedFile !== 'string' || reportedFile.trim() === '') {
        throw new TypeError('files_written contiene una ruta no válida');
      }
      absolute = path.isAbsolute(reportedFile)
        ? resolveWorkspacePath(path.relative(ROOT, path.resolve(reportedFile)), 'files_written')
        : resolveWorkspacePath(reportedFile, 'files_written');
      const realFile = realpathSync(absolute);
      if (!isWithin(ROOT_REAL, realFile)) throw new Error('files_written resuelve fuera del workspace');
      if (!allowedRealPaths.some((allowed) => isWithin(allowed, realFile))) {
        throw new Error(`El agente escribió fuera de allowed_files: ${path.relative(ROOT, absolute)}`);
      }
      absolute = realFile;
    } catch (error) {
      errors.push(error.message);
      continue;
    }
    if (!statSync(absolute).isFile()) {
      errors.push(`El archivo declarado no es un archivo: ${path.relative(ROOT, absolute)}`);
      continue;
    }

    const source = readFileSync(absolute, 'utf8');
    const extension = path.extname(absolute).toLowerCase();
    try {
      if (['.js', '.mjs', '.cjs'].includes(extension)) {
        execFileSync(process.execPath, ['--check', absolute], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        methods.push({ file: path.relative(ROOT, absolute), method: 'node-syntax' });
      } else if (['.ts', '.tsx', '.jsx'].includes(extension)) {
        const result = ts.transpileModule(source, {
          fileName: absolute,
          reportDiagnostics: true,
          compilerOptions: {
            jsx: ts.JsxEmit.ReactJSX,
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
          },
        });
        const diagnostics = (result.diagnostics || [])
          .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
        if (diagnostics.length > 0) {
          throw new Error(diagnostics
            .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
            .join('\n'));
        }
        methods.push({ file: path.relative(ROOT, absolute), method: 'typescript-syntax' });
      } else if (extension === '.json') {
        JSON.parse(source);
        methods.push({ file: path.relative(ROOT, absolute), method: 'json-parse' });
      } else {
        methods.push({ file: path.relative(ROOT, absolute), method: 'file-existence' });
      }
    } catch (error) {
      const details = error.stderr?.toString('utf8').trim() || error.message;
      errors.push(`Verificación fallida para ${path.relative(ROOT, absolute)}: ${details}`);
      continue;
    }
    writtenFiles.push(path.relative(ROOT, absolute));
  }
  return { ok: errors.length === 0, errors, methods, files: writtenFiles };
}

async function pollTask(taskId, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    const response = await requestJson(`/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`);
    if (!response.ok) {
      throw new Error(`Polling de ${taskId} falló con HTTP ${response.status}: ${JSON.stringify(response.data)}`);
    }
    const task = response.data;
    const status = String(task.status || task.task?.status || task.state || '').toLowerCase();
    if (status === 'pending_approval' || task.approval_id || task.approval?.id) {
      throw new Error(`La tarea ${taskId} requiere aprobación explícita; no se autoaprueba`);
    }
    if (TERMINAL_STATUSES.has(status)) return task;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timeout esperando la tarea ${taskId} (${timeoutMs} ms)`);
}

async function recordOutcome(outcome, taskId) {
  const body = {
    agent_name: 'ImprovementDiscoveryAgent',
    task_type: 'improvement',
    task_id: `${taskId}-outcome`,
    parameters: { mode: 'record_outcome', pattern_id: 'delegate_verify_loop', outcome },
  };
  try {
    const response = await requestJson('/api/v1/subagents/execute', { method: 'POST', body });
    const ok = response.ok && response.data.success !== false;
    return {
      ok,
      status: response.status,
      ...(ok ? {} : { error: response.data.error || `HTTP ${response.status}` }),
    };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export async function executeDelegateVerifyLoop(config) {
  const rounds = [];
  let instruction = '';
  let evidenceFiles = [];
  let operationalError = null;
  const instructionFile = config.instructionFile
    ? path.resolve(ROOT, config.instructionFile)
    : null;
  const reportPath = path.join(ROOT, 'reports', `delegate-verify-loop-${Date.now()}-${process.pid}.json`);

  try {
    instruction = (config.instruction ?? (instructionFile
      ? readFileSync(instructionFile, 'utf8')
      : '')).trim();
    if (!instruction) throw new Error('La instrucción está vacía');
    if (instructionFile && (!existsSync(instructionFile)
      || !isWithin(ROOT_REAL, realpathSync(instructionFile)))) {
      throw new Error('--instruction-file resuelve fuera del workspace');
    }
    evidenceFiles = validateEvidenceFiles([
      ...(config.evidenceFiles || []),
      ...(instructionFile ? [path.relative(ROOT, instructionFile)] : []),
    ]);

    if (Buffer.byteLength(instruction, 'utf8') > MAX_INSTRUCTION_BYTES) {
      if (!instructionFile && config.evidenceFiles.length === 0) {
        throw new Error('Una instrucción larga inline requiere evidence_files con la spec original');
      }
      instruction = compressSpec(instruction, MAX_INSTRUCTION_BYTES);
    }
    if (Buffer.byteLength(instruction, 'utf8') > MAX_INSTRUCTION_BYTES) {
      throw new Error(`La instrucción supera ${MAX_INSTRUCTION_BYTES} bytes después de comprimir`);
    }

    const contractsResponse = await requestJson('/api/v1/subagents/contracts');
    if (!contractsResponse.ok) {
      throw new Error(`No se pudieron leer los contratos del sidecar: HTTP ${contractsResponse.status}`);
    }

    let currentInstruction = instruction;
    for (let index = 1; index <= config.rounds; index += 1) {
      const taskId = `${config.taskPrefix}-round-${index}`;
      const body = {
        agent_name: 'CodeGenerationAgent',
        task_type: 'code_generation',
        required_capability: config.requiredCapability || 'local_code_generation',
        background: true,
        task_id: taskId,
        parameters: {
          ...config.parameters,
          instruction: currentInstruction,
          allowed_files: config.allowedFiles.map((file) => ({ path: file, mode: config.mode })),
          evidence_files: evidenceFiles,
        },
        ...(config.context ? { context: config.context } : {}),
      };
      const contractCheck = checkContractRequest(contractsResponse.data, body);
      if (!contractCheck.ok) {
        throw new Error(`Contrato CodeGenerationAgent rechazado: ${contractCheck.errors.join('; ')}`);
      }

      const dispatch = await requestJson('/api/v1/subagents/execute', { method: 'POST', body });
      if (!dispatch.ok) {
        throw new Error(`Dispatch ${taskId} falló con HTTP ${dispatch.status}: ${JSON.stringify(dispatch.data)}`);
      }
      if (dispatch.data.error_code === 'PENDING_APPROVAL' || dispatch.data.approval_id || dispatch.data.approval?.id) {
        throw new Error(`La tarea ${taskId} requiere aprobación explícita; no se autoaprueba`);
      }

      const acceptedTaskId = dispatch.data.task_id || taskId;
      const task = await pollTask(acceptedTaskId, config.timeoutMs);
      const taskStatus = String(task.status || task.task?.status || task.state || '').toLowerCase();
      const taskResult = task.result || task.response || task;
      const files = taskResult.files_written || taskResult.result?.files_written;
      const verification = verifyFiles(files, config.allowedFiles);
      if (['failed', 'error', 'cancelled'].includes(taskStatus)) {
        verification.errors.unshift(`La tarea terminó con status=${taskStatus}`);
        verification.ok = false;
      }
      if (taskResult.success === false) {
        verification.errors.unshift(`CodeGenerationAgent informó fallo: ${taskResult.error || 'sin detalle'}`);
        verification.ok = false;
      }
      rounds.push({
        task_id: acceptedTaskId,
        verify_ok: verification.ok,
        files_written: verification.files,
        verification_methods: verification.methods,
        errors: verification.errors,
      });
      if (verification.ok) break;
      currentInstruction = repairInstruction(verification.errors, instruction);
    }
  } catch (error) {
    operationalError = error.message;
    rounds.push({
      task_id: null,
      verify_ok: false,
      files_written: [],
      verification_methods: [],
      errors: [error.message],
    });
  }

  const succeeded = !operationalError && rounds.length > 0 && rounds.at(-1).verify_ok;
  const record = await recordOutcome(succeeded ? 'implemented' : 'failed', config.taskPrefix);
  const finalSuccess = succeeded && record.ok;
  const report = {
    config: {
      instructionFile: instructionFile ? path.relative(ROOT, instructionFile) : null,
      allowedFiles: config.allowedFiles,
      evidenceFiles,
      roundsLimit: config.rounds,
    },
    rounds,
    error: operationalError,
    record_outcome: record,
    final_status: finalSuccess ? 'success' : 'failed',
    timestamp: new Date().toISOString(),
  };
  await withNervioWrite({
    task: `${config.taskPrefix}-report`,
    paths: [path.relative(ROOT, reportPath)],
    note: 'Persistir resultado de delegate-verify-loop',
    write: async () => {
      mkdirSync(path.dirname(reportPath), { recursive: true });
      writeFileSync(reportPath, JSON.stringify(report, null, 2));
    },
  });
  console.log(`final_status=${finalSuccess ? 'success' : 'failed'}`);
  console.log(`report=${reportPath}`);
  return { success: finalSuccess, reportPath, report };
}

async function main() {
  try {
    const config = parseCliArgs();
    if (!config) {
      console.log('Uso: node scripts/strategy/delegate-verify-loop.mjs --instruction-file <f> --allowed <paths> [--rounds 1..3] [--timeout segundos]');
      return;
    }
    const result = await executeDelegateVerifyLoop(config);
    process.exitCode = result.success ? 0 : 1;
  } catch (error) {
    console.error(`delegate-verify-loop: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
