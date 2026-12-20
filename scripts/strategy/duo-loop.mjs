#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const BASE = (process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const headers = { 'Content-Type': 'application/json' };
if (KEY) headers['X-Sidecar-Key'] = KEY;
if (VC) headers['x-agent-vc'] = VC;

async function request(route, options = {}) {
  const response = await fetch(`${BASE}${route}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(options.timeoutMs || 30_000),
  });
  const text = await response.text();
  let body = {};
  if (text) {
    try { body = JSON.parse(text); } catch { throw new Error(`${route} devolvió JSON inválido: ${text.slice(0, 300)}`); }
  }
  if (!response.ok) throw new Error(`${route} HTTP ${response.status}: ${text.slice(0, 500)}`);
  return body;
}

export async function runDuoLoop({ pairName, instruction, maxRounds = 2, parameters = {} } = {}) {
  // /duo/pairs puede tardar >30s bajo carga (el sidecar está busy con
  // missions); 120s evita el abort antes de siquiera submitear el dúo.
  const pairs = await request('/api/v1/subagents/duo/pairs', { timeoutMs: 120_000 });
  const available = pairs.pairs || [];
  const selectedPairName = pairName || 'plan-verify';
  const pair = available.find((entry) => entry.name === selectedPairName);
  if (!pair) throw new Error(`Par dúo desconocido o no disponible: ${selectedPairName}`);
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new Error('parameters debe ser un objeto JSON');
  }
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 5) {
    throw new Error('maxRounds debe ser un entero entre 1 y 5');
  }

  const taskId = `duo-loop-${Date.now()}`;
  const taskInstruction = instruction || `Revisar y verificar el par ${pair.name} con evidencia real del workspace`;
  const { duo: duoOptions, ...agentParameters } = parameters;
  // /duo/pairs devuelve verifiers como objetos {agent, purpose, ...}
  // (ver agent_contracts::duo_pairs_payload) — normalizar a nombres.
  const verifierNames = (pair.verifiers || []).map((v) =>
    typeof v === 'string' ? v : v?.agent
  );
  const repoInspectorVerifier = verifierNames.includes('RepoInspectorAgent');
  if (repoInspectorVerifier && (
    typeof agentParameters.pattern !== 'string'
    || !agentParameters.pattern.trim()
    || !Array.isArray(agentParameters.paths)
    || agentParameters.paths.length === 0
  )) {
    throw new Error('Este par requiere parameters.pattern y parameters.paths para verificar evidencia concreta');
  }
  const submitted = await request('/api/v1/subagents/duo', {
    method: 'POST',
    timeoutMs: 30_000,
    body: JSON.stringify({
      task_id: taskId,
      task_type: pair.task_types?.[0] || 'duo',
      background: true,
      parameters: {
        ...agentParameters,
        goal: agentParameters.goal || taskInstruction,
        ...(repoInspectorVerifier && { require_match: true }),
        duo: {
          ...(duoOptions && typeof duoOptions === 'object' && !Array.isArray(duoOptions) ? duoOptions : {}),
          pair: pair.name,
          max_rounds: maxRounds,
        },
        instruction: taskInstruction,
        pattern: agentParameters.pattern || 'duo|verify|evidence|checkpoint',
        // El pattern default es una alternancia regex — sin regex_mode el
        // inspector lo busca literal, matchea 0 y require_match emite
        // passed=false → Fail → revise_exhausted en cada corrida. Un
        // pattern custom del caller se respeta literal (comportamiento
        // previo); solo el default alternativo necesita regex.
        regex_mode: agentParameters.regex_mode ?? !agentParameters.pattern,
      },
    }),
  });
  if (!submitted.task_id) throw new Error('El dúo no devolvió task_id');

  for (let attempt = 0; attempt < 600; attempt++) {
    // Un poll lento (sidecar ocupado) no debe matar el loop entero:
    // timeout/transitorio → reintentar en el próximo tick.
    let task;
    try {
      task = await request(`/api/v1/subagents/tasks/${submitted.task_id}`, { timeoutMs: 15_000 });
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }
    if (!['running', 'queued'].includes(task.status)) {
      const report = {
        task_id: submitted.task_id,
        pair: pair.name,
        status: task.status,
        response: task.response,
        completed_at: task.completed_at,
      };
      mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
      const reportPath = path.join(ROOT, 'reports', `duo-loop-${taskId}.json`);
      writeFileSync(reportPath, JSON.stringify(report, null, 2));
      return { ...report, reportPath };
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Dúo ${submitted.task_id} excedió el timeout de polling`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pairArg = process.argv.find((arg) => arg.startsWith('--pair='))?.split('=')[1];
  const instructionArg = process.argv.find((arg) => arg.startsWith('--instruction='))?.slice('--instruction='.length);
  const parametersArg = process.argv.find((arg) => arg.startsWith('--parameters='))?.slice('--parameters='.length);
  const maxRoundsArg = process.argv.find((arg) => arg.startsWith('--max-rounds='))?.split('=')[1];
  // Flags de conveniencia para pares con RepoInspectorAgent (exigen
  // pattern+paths): evitan embeber JSON con comillas en args de pm2.
  const patternArg = process.argv.find((arg) => arg.startsWith('--pattern='))?.slice('--pattern='.length);
  const pathsArg = process.argv.find((arg) => arg.startsWith('--paths='))?.slice('--paths='.length);
  const regexModeArg = process.argv.includes('--regex-mode');
  const parameters = parametersArg
    ? JSON.parse(parametersArg)
    : {
        ...(patternArg ? { pattern: patternArg } : {}),
        ...(pathsArg ? { paths: pathsArg.split(',').map((p) => p.trim()).filter(Boolean) } : {}),
        ...(regexModeArg ? { regex_mode: true } : {}),
      };
  Promise.resolve()
    .then(() => runDuoLoop({
      pairName: pairArg,
      instruction: instructionArg,
      parameters,
      maxRounds: maxRoundsArg === undefined ? 2 : Number(maxRoundsArg),
    }))
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .catch((error) => {
      console.error(`[duo-loop] ${error.message}`);
      process.exitCode = 1;
    });
}
