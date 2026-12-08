#!/usr/bin/env node
/**
 * Reporte B2 — desglose caller_error vs agent_error por agente.
 * Lee estadísticas append-only, tareas retenidas y contratos locales, sin LLM ni red.
 * Uso: node scripts/strategy/agent-failure-report.mjs [--min-fail N] [--top N] [--output path]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PERF = path.join(ROOT, 'rust-prediction-sidecar', 'data', 'agent_perf.jsonl');
const CONTRACTS = path.join(ROOT, 'rust-autonomous-sidecar', 'src', 'agent_contracts.rs');
const ASYNC_TASKS = path.join(ROOT, '.agents', 'data', 'async_tasks.json');
const CLASSIFIED_FAILURE_KINDS = new Set(['caller_error', 'agent_error', 'infra_error']);

function isClassifiedFailureKind(kind) {
  return CLASSIFIED_FAILURE_KINDS.has(kind);
}

function splitJsonObjects(line) {
  const objects = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        objects.push(line.slice(start, index + 1));
        start = -1;
      }
    }
  }

  if (depth !== 0 || start >= 0) {
    throw new Error('bloque JSON inacabado');
  }
  if (objects.length === 0) return [line];
  return objects;
}

export function parseAgentRows(contents) {
  const rows = [];
  for (const [index, line] of contents.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const segments = splitJsonObjects(line);
    for (const segment of segments) {
      let row;
      try {
        row = JSON.parse(segment);
      } catch (error) {
        throw new Error(`agent_perf.jsonl línea ${index + 1}: JSON inválido (${error.message})`);
      }
      if (!row || typeof row !== 'object' || Array.isArray(row)
        || typeof row.agent_name !== 'string' || row.agent_name.length === 0
        || typeof row.success !== 'boolean') {
        throw new Error(`agent_perf.jsonl línea ${index + 1}: faltan agent_name o success válidos`);
      }
      rows.push(row);
    }
  }
  return rows;
}

export function parseAsyncTasks(contents) {
  let tasks;
  try {
    tasks = JSON.parse(contents);
  } catch (error) {
    throw new Error(`async_tasks.json inválido (${error.message})`);
  }
  if (!Array.isArray(tasks) || tasks.some((task) => (
    !task || typeof task !== 'object' || Array.isArray(task)
    || typeof task.task_id !== 'string' || typeof task.status !== 'string'
  ))) {
    throw new Error('async_tasks.json debe contener una lista de tareas con task_id y status');
  }
  return tasks;
}

export function parseRegisteredAgents(source) {
  const agents = [...source.matchAll(/AgentContract\s*\{\s*agent:\s*"([^"]+)"/g)]
    .map(([, name]) => name);
  if (agents.length === 0) throw new Error('No se encontraron agentes en AgentContract');
  if (new Set(agents).size !== agents.length) {
    throw new Error('AgentContract contiene nombres de agente duplicados');
  }
  return agents;
}

export function aggregateAgentFailures(rows, registeredAgents) {
  const byAgent = new Map(registeredAgents.map((agent) => [agent, {
    agent,
    executions: 0,
    successes: 0,
    failures: 0,
    callerErrors: 0,
    agentErrors: 0,
    infraErrors: 0,
    unclassifiedErrors: 0,
    missingFailureKind: 0,
    explicitUnclassifiedKind: 0,
    unknownFailureKind: 0,
    durationMs: 0,
  }]));

  for (const row of rows) {
    const data = byAgent.get(row.agent_name) || {
      agent: row.agent_name,
      executions: 0,
      successes: 0,
      failures: 0,
      callerErrors: 0,
      agentErrors: 0,
      infraErrors: 0,
      unclassifiedErrors: 0,
      missingFailureKind: 0,
      explicitUnclassifiedKind: 0,
      unknownFailureKind: 0,
      durationMs: 0,
    };
    data.executions += 1;
    data.durationMs += Number.isFinite(row.execution_time_ms) ? row.execution_time_ms : 0;
    if (row.success) {
      data.successes += 1;
    } else {
      data.failures += 1;
      if (row.failure_kind === 'caller_error') data.callerErrors += 1;
      else if (row.failure_kind === 'agent_error') data.agentErrors += 1;
      else if (row.failure_kind === 'infra_error') data.infraErrors += 1;
      else {
        data.unclassifiedErrors += 1;
        if (row.failure_kind === undefined || row.failure_kind === null || row.failure_kind === '') {
          data.missingFailureKind += 1;
        } else if (row.failure_kind === 'unclassified') {
          data.explicitUnclassifiedKind += 1;
        } else {
          data.unknownFailureKind += 1;
        }
      }
    }
    byAgent.set(row.agent_name, data);
  }

  return [...byAgent.values()].map((data) => ({
    ...data,
    successPct: data.executions ? Math.round(100 * data.successes / data.executions) : null,
    meanDurationMs: data.executions ? Math.round(data.durationMs / data.executions) : null,
  }));
}

export function correlateRetainedFailures(rows, tasks) {
  const tasksById = new Map(tasks.map((task) => [task.task_id, task]));
  const matches = rows.flatMap((row) => {
    if (row.success || isClassifiedFailureKind(row.failure_kind)
      || typeof row.task_id !== 'string' || !row.task_id) return [];
    const task = tasksById.get(row.task_id);
    if (!task || task.status !== 'failed' || !task.response) return [];
    return [{
      agent: row.agent_name,
      errorCode: typeof task.response.error_code === 'string'
        ? task.response.error_code
        : 'missing_error_code',
      createdAt: task.created_at,
      completedAt: task.completed_at,
    }];
  });
  const byErrorCode = matches.reduce((result, match) => {
    result[match.errorCode] = (result[match.errorCode] || 0) + 1;
    return result;
  }, {});
  const unclassifiedWithTaskId = rows.filter((row) => (
    !row.success && !isClassifiedFailureKind(row.failure_kind)
    && typeof row.task_id === 'string' && row.task_id.length > 0
  )).length;
  const timestamps = matches
    .flatMap((match) => [match.createdAt, match.completedAt])
    .filter((value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)))
    .map((value) => new Date(value).toISOString())
    .sort();
  return {
    retainedTaskCount: tasks.length,
    matchedFailures: matches.length,
    unclassifiedWithTaskId,
    byAgentAndErrorCode: matches.reduce((result, match) => {
      const key = `${match.agent}/${match.errorCode}`;
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {}),
    byErrorCode,
    timestampedMatches: matches.filter((match) => (
      [match.createdAt, match.completedAt].some(
        (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)),
      )
    )).length,
    period: timestamps.length ? [timestamps[0], timestamps[timestamps.length - 1]] : null,
  };
}

export function renderReport({
  rows, agents, retainedTasks = null, minFail = 3, top = 30, date,
}) {
  const summaries = aggregateAgentFailures(rows, agents);
  const timestampedRows = rows
    .map((row) => row.timestamp || row.created_at || row.recorded_at || row.started_at || row.completed_at)
    .filter((value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)))
    .map((value) => new Date(value).toISOString())
    .sort();
  const ranked = summaries
    .filter((summary) => summary.failures >= minFail)
    .sort((a, b) => b.failures - a.failures || a.agent.localeCompare(b.agent))
    .slice(0, top);
  const unobserved = summaries.filter((summary) => summary.executions === 0).map((summary) => summary.agent);
  const totals = summaries.reduce((result, summary) => {
    result.failures += summary.failures;
    result.callerErrors += summary.callerErrors;
    result.agentErrors += summary.agentErrors;
    result.infraErrors += summary.infraErrors;
    result.unclassifiedErrors += summary.unclassifiedErrors;
    result.missingFailureKind += summary.missingFailureKind;
    result.explicitUnclassifiedKind += summary.explicitUnclassifiedKind;
    result.unknownFailureKind += summary.unknownFailureKind;
    return result;
  }, {
    failures: 0,
    callerErrors: 0,
    agentErrors: 0,
    infraErrors: 0,
    unclassifiedErrors: 0,
    missingFailureKind: 0,
    explicitUnclassifiedKind: 0,
    unknownFailureKind: 0,
  });
  const classifiedFailures = totals.callerErrors + totals.agentErrors + totals.infraErrors;
  const callerPct = classifiedFailures
    ? `${Math.round(100 * totals.callerErrors / classifiedFailures)}%`
    : 'sin fallos clasificados';

  let markdown = `# Agent Failure Report — ${date}\n\n`;
  markdown += `Fuente: \`rust-prediction-sidecar/data/agent_perf.jsonl\` (${rows.length} ejecuciones); registry: \`rust-autonomous-sidecar/src/agent_contracts.rs\` (${agents.length} agentes).\n\n`;
  markdown += `Cobertura temporal: ${timestampedRows.length}/${rows.length} filas con timestamp; ${rows.length - timestampedRows.length} filas históricas sin fecha verificable.\n`;
  markdown += timestampedRows.length > 0
    ? `Periodo observable solo en filas timestamped: ${timestampedRows[0]} — ${timestampedRows[timestampedRows.length - 1]}.\n\n`
    : 'Freshness temporal no verificable: ninguna fila incluye timestamp.\n\n';
  markdown += '**Clasificación**: caller_error, agent_error e infra_error se cuentan por separado. Los fallos sin `failure_kind` quedan como `unclassified`; no se atribuyen al agente por defecto.\n\n';
  markdown += '| Agente | exec | fallos | ok% | caller | agent | infra | sin clasificar | ms prom |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|\n';
  for (const summary of ranked) {
    markdown += `| ${summary.agent} | ${summary.executions} | ${summary.failures} | ${summary.successPct}% | ${summary.callerErrors} | ${summary.agentErrors} | ${summary.infraErrors} | ${summary.unclassifiedErrors} | ${summary.meanDurationMs} |\n`;
  }
  markdown += '\n## Cobertura del registry\n\n';
  markdown += `- Agentes sin ejecuciones registradas: ${unobserved.length}${unobserved.length ? ` — ${unobserved.join(', ')}` : ''}.\n`;
  markdown += `- Fallos: ${totals.failures}; caller_error: ${totals.callerErrors}; agent_error: ${totals.agentErrors}; infra_error: ${totals.infraErrors}; sin clasificar: ${totals.unclassifiedErrors}.\n`;
  markdown += `- Sin clasificar: failure_kind ausente=${totals.missingFailureKind}; explícito unclassified=${totals.explicitUnclassifiedKind}; valor no reconocido=${totals.unknownFailureKind}.\n`;
  markdown += `- Proporción caller_error entre fallos clasificados: ${callerPct}.\n`;
  markdown += '\n## Correlación con tareas retenidas\n\n';
  if (retainedTasks === null) {
    markdown += 'No disponible: `.agents/data/async_tasks.json` no existe; no se infieren causas ni fechas.\n';
  } else {
    const correlation = correlateRetainedFailures(rows, retainedTasks);
    markdown += `- Fuente: \`.agents/data/async_tasks.json\` (${correlation.retainedTaskCount} tareas retenidas).\n`;
    markdown += `- Fallos sin clasificar correlacionados por \`task_id\` con tareas fallidas retenidas: ${correlation.matchedFailures}/${totals.unclassifiedErrors}.\n`;
    markdown += `- Fallos sin clasificar con \`task_id\` presente: ${correlation.unclassifiedWithTaskId}/${totals.unclassifiedErrors}.\n`;
    markdown += `- Agente y código de respuesta: ${Object.entries(correlation.byAgentAndErrorCode)
      .map(([key, count]) => `\`${key}\`=${count}`).join(', ') || 'ninguno'}.\n`;
    markdown += `- Códigos guardados en la respuesta: ${Object.entries(correlation.byErrorCode)
      .map(([code, count]) => `\`${code}\`=${count}`).join(', ') || 'ninguno'}.\n`;
    markdown += `- Tareas correlacionadas con \`created_at\` o \`completed_at\` válidos: ${correlation.timestampedMatches}/${correlation.matchedFailures}.\n`;
    markdown += `- Filas JSONL históricas no modificadas; los códigos genéricos no se convierten en caller/agent/infra: `;
    markdown += 'continúan como sin clasificar salvo que una fuente identifique la causa.\n';
    markdown += correlation.period
      ? `- Rango de fechas recuperable solo por join de task_id: ${correlation.period[0]} — ${correlation.period[1]}.\n`
      : '- El store retenido no aporta fechas válidas para los fallos correlacionados.\n';
  }
  return markdown;
}

function parseCountOption(args, name, fallback, minimum) {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const value = Number(args[index + 1]);
  if (!Number.isInteger(value) || value < minimum) {
    throw new Error(`${name} debe ser un entero >= ${minimum}`);
  }
  return value;
}

function outputPath(args, date) {
  const index = args.indexOf('--output');
  const requested = index >= 0 ? args[index + 1] : path.join('reports', `agent-failure-report-${date}.md`);
  if (!requested || requested.startsWith('--')) throw new Error('--output requiere una ruta');
  const fullPath = path.resolve(ROOT, requested);
  const relative = path.relative(ROOT, fullPath);
  if (relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('--output debe quedar dentro del workspace');
  }
  if (fs.existsSync(fullPath)) throw new Error(`No se sobrescribe un reporte existente: ${requested}`);
  return fullPath;
}

function main() {
  if (!fs.existsSync(PERF)) throw new Error(`No existe la fuente de ejecuciones: ${PERF}`);
  if (!fs.existsSync(CONTRACTS)) throw new Error(`No existe la fuente de contratos: ${CONTRACTS}`);
  const args = process.argv.slice(2);
  const minFail = parseCountOption(args, '--min-fail', 3, 0);
  const top = parseCountOption(args, '--top', 30, 1);
  const date = new Date().toISOString().slice(0, 10);
  const rows = parseAgentRows(fs.readFileSync(PERF, 'utf8'));
  const agents = parseRegisteredAgents(fs.readFileSync(CONTRACTS, 'utf8'));
  const retainedTasks = fs.existsSync(ASYNC_TASKS)
    ? parseAsyncTasks(fs.readFileSync(ASYNC_TASKS, 'utf8'))
    : null;
  const markdown = renderReport({ rows, agents, retainedTasks, minFail, top, date });
  const destination = outputPath(args, date);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, markdown, { encoding: 'utf8', flag: 'wx' });
  console.log(`Reporte escrito: ${path.relative(ROOT, destination)}`);
  console.log(markdown);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`[agent-failure-report] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
