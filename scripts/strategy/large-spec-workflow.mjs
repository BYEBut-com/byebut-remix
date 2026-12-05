#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAX_INSTRUCTION_BYTES = 2048;
const MAX_EVIDENCE_FILES = 8;
const MAX_EVIDENCE_FILE_BYTES = 16 * 1024;
const MAX_TOTAL_EVIDENCE_BYTES = 32 * 1024;
const MAX_ALLOWED_FILES_PER_SECTION = 5;
const MAX_ROUNDS_TIMEOUT_MS = 86_400_000;

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const HEADERS = {
  'Content-Type': 'application/json',
  'X-Sidecar-Key': KEY,
  'x-agent-vc': VC,
};

function printHelp() {
  console.log(`Uso: npm run harness:large-spec -- --spec-file <spec.md> --section-plan <plan.json> [opciones]

El plan JSON asigna cada heading Markdown a archivos de salida distintos:
  {"sections":[{"heading":"API","allowed_files":["src/api.ts"]}]}

Opciones:
  --evidence-files <p1,p2,...>  Evidencia adicional de solo lectura.
  --mode <Create|Overwrite>     Modo de escritura. Default: Overwrite.
  --timeout <ms>                Timeout por subtarea. Default: 900000.
  --poll-interval-ms <ms>        Intervalo de polling. Default: 5000.
  --task-prefix <id>             Prefijo para tareas y reporte.
  --dry-run                      Muestra las subtareas sin llamar al sidecar.
  --help                         Muestra esta ayuda.`);
}

export function parseArgs(args = process.argv.slice(2)) {
  const options = {
    specFile: null,
    sectionPlan: null,
    evidenceFiles: [],
    mode: 'Overwrite',
    timeout: 900000,
    pollIntervalMs: 5000,
    taskPrefix: `large-spec-${Date.now()}`,
    dryRun: false,
    help: false,
  };
  const valued = new Map([
    ['--spec-file', 'specFile'],
    ['--section-plan', 'sectionPlan'],
    ['--evidence-files', 'evidenceFiles'],
    ['--mode', 'mode'],
    ['--timeout', 'timeout'],
    ['--poll-interval-ms', 'pollIntervalMs'],
    ['--task-prefix', 'taskPrefix'],
  ]);

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help') {
      options.help = true;
      continue;
    }
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    const key = valued.get(arg);
    if (!key) throw new Error(`Opción desconocida: ${arg}`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Falta valor para ${arg}`);
    options[key] = value;
    index += 1;
  }

  options.evidenceFiles = Array.isArray(options.evidenceFiles)
    ? options.evidenceFiles
    : options.evidenceFiles.split(',').map((file) => file.trim()).filter(Boolean);
  for (const key of ['timeout', 'pollIntervalMs']) {
    if (typeof options[key] === 'string') options[key] = Number.parseInt(options[key], 10);
  }
  return options;
}

function isWithinRoot(fullPath) {
  const relative = path.relative(ROOT, fullPath);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function validateWorkspacePath(file, label) {
  if (typeof file !== 'string' || !file.trim() || path.isAbsolute(file)) {
    throw new Error(`${label} debe ser una ruta relativa válida del workspace: ${file}`);
  }
  const absolute = path.resolve(ROOT, file);
  if (!isWithinRoot(absolute)) {
    throw new Error(`${label} queda fuera del workspace: ${file}`);
  }
  return absolute;
}

function decodeUtf8(buffer, label) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new Error(`${label} no contiene UTF-8 válido`);
  }
}

export function splitMarkdownSections(markdown) {
  const sections = [];
  let current = null;
  let inFence = false;
  let fenceMarker = null;
  const preamble = [];

  for (const line of markdown.split(/\r?\n/)) {
    const fence = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
        fenceMarker = null;
      }
      (current ? current.lines : preamble).push(line);
      continue;
    }
    const heading = !inFence && line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      if (current) sections.push({ heading: current.heading, body: current.lines.join('\n').trim() });
      current = { heading: heading[2].trim(), lines: [] };
      continue;
    }
    (current ? current.lines : preamble).push(line);
  }
  if (current) sections.push({ heading: current.heading, body: current.lines.join('\n').trim() });
  if (preamble.join('\n').trim()) {
    throw new Error('La spec tiene texto antes del primer heading Markdown; agregá un heading para esa sección.');
  }
  if (sections.length === 0) throw new Error('La spec debe contener headings Markdown para dividir subtareas.');
  const headings = new Set();
  for (const section of sections) {
    if (headings.has(section.heading)) throw new Error(`Heading duplicado en la spec: ${section.heading}`);
    headings.add(section.heading);
  }
  return sections;
}

function clipUtf8(value, maxBytes) {
  let clipped = '';
  let bytes = 0;
  for (const character of value) {
    const characterBytes = Buffer.byteLength(character, 'utf8');
    if (bytes + characterBytes > maxBytes) break;
    clipped += character;
    bytes += characterBytes;
  }
  return clipped;
}

export function extractCompressedPatterns(markdown, maxBytes = 480) {
  const patterns = [];
  const seen = new Set();
  let inFence = false;
  let fenceMarker = null;
  let usedBytes = 0;
  let omitted = 0;
  const priorityPattern = /\b(must|required|shall|never|only|acceptance|constraint|debe|deben|obligatorio|nunca|solo|aceptación|restricción)\b/i;

  for (const line of markdown.split(/\r?\n/)) {
    const fence = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
        fenceMarker = null;
      }
      continue;
    }
    if (inFence) continue;

    const text = line.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const isHeading = /^#{1,6}\s/.test(text);
    const isTechnical = /`[^`]+`|(?:[A-Za-z]:\\|(?:\.{0,2}\/)?[\w.-]+\/[\w./-]+)/.test(text);
    if (!isHeading && !priorityPattern.test(text) && !isTechnical) continue;
    const candidate = clipUtf8(text, 120);
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const addition = `- ${candidate}\n`;
    const bytes = Buffer.byteLength(addition, 'utf8');
    if (usedBytes + bytes > maxBytes || patterns.length >= 12) {
      omitted += 1;
      continue;
    }
    patterns.push(candidate);
    usedBytes += bytes;
  }
  return { patterns, omitted, bytes: usedBytes };
}

function readEvidenceFiles(files) {
  if (files.length > MAX_EVIDENCE_FILES) {
    throw new Error(`Se admiten como máximo ${MAX_EVIDENCE_FILES} evidence_files`);
  }
  const seen = new Set();
  let totalBytes = 0;
  return files.map((file) => {
    const absolute = validateWorkspacePath(file, 'evidence_file');
    const normalized = path.relative(ROOT, absolute);
    if (seen.has(normalized.toLowerCase())) throw new Error(`evidence_file duplicado: ${file}`);
    seen.add(normalized.toLowerCase());
    if (!existsSync(absolute)) throw new Error(`No existe evidence_file: ${file}`);
    const bytes = statSync(absolute).size;
    if (bytes > MAX_EVIDENCE_FILE_BYTES) {
      throw new Error(`evidence_file ${file} supera ${MAX_EVIDENCE_FILE_BYTES} bytes`);
    }
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_EVIDENCE_BYTES) {
      throw new Error(`evidence_files supera el total de ${MAX_TOTAL_EVIDENCE_BYTES} bytes`);
    }
    return normalized;
  });
}

function readPlan(planPath) {
  const absolute = validateWorkspacePath(planPath, '--section-plan');
  if (!existsSync(absolute)) throw new Error(`No existe section plan: ${planPath}`);
  let plan;
  try {
    plan = JSON.parse(readFileSync(absolute, 'utf8'));
  } catch (error) {
    throw new Error(`No se pudo leer section plan JSON: ${error.message}`);
  }
  if (!Array.isArray(plan.sections) || plan.sections.length === 0) {
    throw new Error('section plan debe contener sections[] no vacío');
  }
  return plan.sections;
}

function buildInstruction(section, patterns, specFile, sourceAvailable) {
  const patternText = (items) => items.patterns.length
    ? items.patterns.map((pattern) => `- ${pattern}`).join('\n')
    : '- Sin patrones globales detectables; seguí el contenido original de esta sección.';
  const createInstruction = (globalPatterns, sectionContent, sourceIsEvidence) => {
    const header = [
      `Implementá únicamente la sección "${section.heading}" de ${specFile}.`,
      'Patrones globales comprimidos (referencias; no reemplazan los requisitos originales):',
      patternText(globalPatterns),
      sourceIsEvidence
        ? 'La spec completa está adjunta como evidence_file de solo lectura y prevalece sobre este resumen.'
        : 'Contenido original de la sección:',
      '',
    ].join('\n');
    return `${header}${sectionContent}`;
  };
  let instruction = createInstruction(patterns, section.body, false);
  let compressedPatterns = false;
  let sectionPatternsOmitted = 0;
  if (Buffer.byteLength(instruction, 'utf8') > MAX_INSTRUCTION_BYTES && sourceAvailable) {
    const sectionPatterns = extractCompressedPatterns(section.body, 780);
    if (sectionPatterns.patterns.length === 0) {
      throw new Error(
        `La sección "${section.heading}" supera el límite y no contiene patrones comprimibles; dividila en headings más chicos.`,
      );
    }
    const compactGlobalPatterns = extractCompressedPatterns(
      patterns.patterns.join('\n'),
      300,
    );
    instruction = createInstruction(
      compactGlobalPatterns,
      `Resumen determinista de la sección (consultá la spec completa en evidence_files):\n${patternText(sectionPatterns)}`,
      true,
    );
    compressedPatterns = true;
    sectionPatternsOmitted = sectionPatterns.omitted;
  }
  const bytes = Buffer.byteLength(instruction, 'utf8');
  if (bytes > MAX_INSTRUCTION_BYTES) {
    throw new Error(
      `La sección "${section.heading}" genera una instrucción de ${bytes} bytes (> ${MAX_INSTRUCTION_BYTES}); dividila en headings más chicos.`,
    );
  }
  return { instruction, compressedPatterns, sectionPatternsOmitted };
}

export function buildSubtasks({ specFile, markdown, planSections, evidenceFiles = [], mode = 'Overwrite' }) {
  const sourceSections = splitMarkdownSections(markdown);
  const sourceByHeading = new Map(sourceSections.map((section) => [section.heading, section]));
  const planByHeading = new Map();
  const assignedFiles = new Set();
  const specAbsolute = validateWorkspacePath(specFile, 'spec_file');
  const specEvidence = statSync(specAbsolute).size <= MAX_EVIDENCE_FILE_BYTES ? [specFile] : [];
  for (const item of planSections) {
    if (!item || typeof item.heading !== 'string' || !Array.isArray(item.allowed_files) || item.allowed_files.length === 0) {
      throw new Error('Cada entrada del plan requiere heading y allowed_files[] no vacío');
    }
    if (item.allowed_files.length > MAX_ALLOWED_FILES_PER_SECTION) {
      throw new Error(`La sección "${item.heading}" supera el límite de ${MAX_ALLOWED_FILES_PER_SECTION} archivos`);
    }
    if (item.evidence_files !== undefined && !Array.isArray(item.evidence_files)) {
      throw new Error(`evidence_files debe ser un array en la sección "${item.heading}"`);
    }
    if (planByHeading.has(item.heading)) throw new Error(`Heading duplicado en section plan: ${item.heading}`);
    const source = sourceByHeading.get(item.heading);
    if (!source) throw new Error(`El heading "${item.heading}" no existe en la spec`);
    if (!source.body) throw new Error(`La sección "${item.heading}" está vacía`);
    const allowedFiles = item.allowed_files.map((file) => {
      const absolute = validateWorkspacePath(file, 'allowed_file');
      const normalized = path.relative(ROOT, absolute);
      if (assignedFiles.has(normalized.toLowerCase())) {
        throw new Error(`Cada archivo debe pertenecer a una única sección; duplicado: ${file}`);
      }
      assignedFiles.add(normalized.toLowerCase());
      return normalized;
    });
    planByHeading.set(item.heading, {
      ...source,
      allowedFiles,
      evidenceFiles: item.evidence_files || [],
    });
  }

  const missing = sourceSections.filter((section) => !planByHeading.has(section.heading));
  if (missing.length) {
    throw new Error(`Faltan headings en section plan: ${missing.map((section) => section.heading).join(', ')}`);
  }
  const patterns = extractCompressedPatterns(markdown);
  return sourceSections.map((source, index) => {
    const section = planByHeading.get(source.heading);
    const evidenceFilesForSection = readEvidenceFiles([
      ...new Set([...specEvidence, ...evidenceFiles, ...section.evidenceFiles]),
    ]);
    const instruction = buildInstruction(
      section,
      patterns,
      specFile,
      evidenceFilesForSection.includes(specFile),
    );
    return {
      index: index + 1,
      heading: section.heading,
      instruction: instruction.instruction,
      instruction_bytes: Buffer.byteLength(instruction.instruction, 'utf8'),
      section_compressed: instruction.compressedPatterns,
      section_patterns_omitted: instruction.sectionPatternsOmitted,
      allowed_files: section.allowedFiles,
      evidence_files: evidenceFilesForSection,
      mode,
    };
  });
}

function validateOptions(options) {
  if (!options.specFile || !options.sectionPlan) {
    throw new Error('--spec-file y --section-plan son obligatorios');
  }
  if (!['Create', 'Overwrite'].includes(options.mode)) throw new Error('--mode debe ser Create u Overwrite');
  if (!Number.isInteger(options.timeout) || options.timeout < 1000 || options.timeout > MAX_ROUNDS_TIMEOUT_MS) {
    throw new Error('--timeout debe estar entre 1000 y 86400000 ms');
  }
  if (!Number.isInteger(options.pollIntervalMs) || options.pollIntervalMs < 10 || options.pollIntervalMs > 60000) {
    throw new Error('--poll-interval-ms debe estar entre 10 y 60000 ms');
  }
  if (!/^[A-Za-z0-9._-]+$/.test(options.taskPrefix)) {
    throw new Error('--task-prefix solo puede contener letras, números, punto, guion y guion bajo');
  }
  const specPath = validateWorkspacePath(options.specFile, '--spec-file');
  if (!existsSync(specPath) || !statSync(specPath).isFile()) throw new Error(`No existe spec file: ${options.specFile}`);
  options.specFile = path.relative(ROOT, specPath);
  options.specPath = specPath;
  options.evidenceFiles = readEvidenceFiles(options.evidenceFiles);
  options.planSections = readPlan(options.sectionPlan);
}

async function fetchJson(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.json().catch(() => ({})) || {};
    return { response, body };
  } finally {
    clearTimeout(timer);
  }
}

async function assertCodegenContract() {
  const { response, body } = await fetchJson(`${BASE}/api/v1/subagents/contracts`, { headers: HEADERS });
  if (!response.ok) throw new Error(`No se pudo consultar contratos del sidecar: HTTP ${response.status}`);
  const contracts = Array.isArray(body) ? body : body.contracts || body.agents;
  if (!Array.isArray(contracts)) throw new Error('Respuesta inválida de /api/v1/subagents/contracts');
  const codegen = contracts.find((contract) => (contract.agent || contract.name) === 'CodeGenerationAgent');
  if (!codegen) throw new Error('CodeGenerationAgent no está registrado');
  if (!Array.isArray(codegen.task_types) || !codegen.task_types.includes('code_generation')) {
    throw new Error('CodeGenerationAgent no declara task_type=code_generation');
  }
  if (!Array.isArray(codegen.limits) || !codegen.limits.some((limit) => limit.includes('large_spec_handling'))) {
    throw new Error('El contrato de CodeGenerationAgent no declara large_spec_handling');
  }
}

async function executeSubtask(subtask, taskId, options) {
  const { response, body } = await fetchJson(`${BASE}/api/v1/subagents/execute`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      agent_name: 'CodeGenerationAgent',
      task_type: 'code_generation',
      required_capability: 'large_spec_handling',
      background: true,
      task_id: taskId,
      parameters: {
        instruction: subtask.instruction,
        allowed_files: subtask.allowed_files.map((file) => ({ path: file, mode: subtask.mode })),
        evidence_files: subtask.evidence_files,
        natural_language: 'es',
      },
      context: {
        spec_digest: {
          source: options.specFile,
          section: subtask.heading,
          instruction_bytes: subtask.instruction_bytes,
        },
      },
    }),
  });
  if (body.error_code === 'PENDING_APPROVAL') {
    return {
      ok: false,
      task_id: body.task_id || taskId,
      status: 'pending_approval',
      error: `La subtarea requiere aprobación humana${body.approval_id ? ` (${body.approval_id})` : ''}`,
    };
  }
  if (!response.ok || body.success === false) {
    return {
      ok: false,
      task_id: body.task_id || taskId,
      status: 'dispatch_failed',
      error: `HTTP ${response.status}: ${JSON.stringify(body).slice(0, 800)}`,
    };
  }

  const remoteTaskId = body.task_id || taskId;
  const deadline = Date.now() + options.timeout;
  let lastPollError = null;
  while (Date.now() < deadline) {
    const waitMs = Math.min(options.pollIntervalMs, deadline - Date.now());
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (Date.now() >= deadline) break;
    try {
      const { response: pollResponse, body: result } = await fetchJson(
        `${BASE}/api/v1/subagents/tasks/${encodeURIComponent(remoteTaskId)}`,
        { headers: HEADERS },
        Math.min(15000, deadline - Date.now()),
      );
      if (!pollResponse.ok) {
        return {
          ok: false,
          task_id: remoteTaskId,
          status: 'poll_failed',
          error: `No se pudo consultar la subtarea: HTTP ${pollResponse.status}`,
        };
      }
      const status = String(result.status || result.task?.status || result.state || '?').toLowerCase();
      if (['completed', 'complete', 'done', 'success', 'failed', 'error', 'cancelled'].includes(status)) {
        const output = result.result || result.response || result;
        const ok = output.success !== false && !['failed', 'error', 'cancelled'].includes(status);
        const files = output.files_written || output.files || [];
        return {
          ok,
          task_id: remoteTaskId,
          status,
          files_written: Array.isArray(files)
            ? files.map((file) => typeof file === 'string'
              ? { path: file }
              : { path: file.path, bytes_written: file.bytes_written })
            : [],
          verification: output.verification?.success ?? output.verification?.ok ?? null,
          error: ok ? null : String(output.error || result.error || 'La subtarea delegada falló').slice(0, 800),
        };
      }
    } catch (error) {
      lastPollError = error.message;
      console.warn(`[LargeSpecWorkflow] polling ${remoteTaskId} falló temporalmente: ${error.message}`);
      if (Date.now() >= deadline) {
        return { ok: false, task_id: remoteTaskId, status: 'poll_failed', error: error.message };
      }
    }
  }
  return {
    ok: false,
    task_id: remoteTaskId,
    status: 'timeout',
    error: `La subtarea superó el timeout de ${options.timeout} ms${lastPollError ? `; último error de polling: ${lastPollError}` : ''}`,
  };
}

async function main() {
  const options = parseArgs();
  if (options.help) {
    printHelp();
    return 0;
  }
  validateOptions(options);
  const markdown = decodeUtf8(readFileSync(options.specPath), options.specFile);
  const specBytes = Buffer.byteLength(markdown, 'utf8');
  if (specBytes <= MAX_INSTRUCTION_BYTES) {
    throw new Error(`La spec tiene ${specBytes} bytes; usá CodeGenerationAgent directamente (umbral ${MAX_INSTRUCTION_BYTES}).`);
  }
  const subtasks = buildSubtasks({
    specFile: options.specFile,
    markdown,
    planSections: options.planSections,
    evidenceFiles: options.evidenceFiles,
    mode: options.mode,
  });
  const patterns = extractCompressedPatterns(markdown);
  const proposal = {
    capability: 'large_spec_handling',
    spec_file: options.specFile,
    spec_bytes: specBytes,
    sections: subtasks.map(({
      index,
      heading,
      instruction_bytes,
      section_compressed,
      section_patterns_omitted,
      allowed_files,
      evidence_files,
    }) => ({
      index,
      heading,
      instruction_bytes,
      section_compressed,
      section_patterns_omitted,
      allowed_files,
      evidence_files,
    })),
    compressed_patterns_count: patterns.patterns.length,
    patterns_omitted: patterns.omitted,
  };
  console.log(`[LargeSpecWorkflow] proposal=${JSON.stringify(proposal)}`);
  if (options.dryRun) return 0;

  await assertCodegenContract();
  const startedAt = Date.now();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const reportPath = path.join(ROOT, 'reports', `large-spec-${stamp}-${options.taskPrefix}.json`);
  const results = [];
  let status = 'success';
  try {
    for (const subtask of subtasks) {
      const taskId = `${options.taskPrefix}-s${subtask.index}`;
      console.log(`[LargeSpecWorkflow] sección=${subtask.heading} task=${taskId}`);
      const result = await executeSubtask(subtask, taskId, options);
      results.push({ heading: subtask.heading, instruction_bytes: subtask.instruction_bytes, ...result });
      if (!result.ok) {
        status = result.status;
        break;
      }
    }
  } catch (error) {
    status = 'failed';
    results.push({ ok: false, status, error: error.message });
  }

  const report = {
    proposal,
    results,
    final_status: status,
    wall_ms: Date.now() - startedAt,
  };
  mkdirSync(path.dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`[LargeSpecWorkflow] final_status=${status} report=${reportPath}`);
  return status === 'success' ? 0 : 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main()
    .then((exitCode) => { process.exitCode = exitCode; })
    .catch((error) => {
      console.error(`[LargeSpecWorkflow] ${error.message}`);
      process.exitCode = 1;
    });
}
