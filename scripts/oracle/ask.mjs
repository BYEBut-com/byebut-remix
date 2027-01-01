#!/usr/bin/env node
/**
 * oracle:ask — CLI del oráculo/predictor (:8087) para agentes y humanos.
 *
 * Cierra el loop Oracle-First: consultar ANTES de decidir, reportar outcome DESPUÉS.
 *
 * Uso:
 *   node scripts/oracle/ask.mjs status [--domain Monetization]
 *   node scripts/oracle/ask.mjs predict --metric mrr_usd --value 1200 --horizon 30 --project byebut
 *   node scripts/oracle/ask.mjs outcomes [--limit 10]
 *   node scripts/oracle/ask.mjs report --metric mrr_usd --value 1150 --period 2026-12
 *
 * La key se lee de .env (SIDECAR_API_KEY) — nunca se imprime.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORACLE = process.env.ORACLE_URL || 'http://127.0.0.1:8087';

function loadKey() {
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY.trim();
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return '';
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^SIDECAR_API_KEY=(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  }
  return '';
}

const KEY = loadKey();
const args = process.argv.slice(2);
const cmd = args[0];

function flag(name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

async function call(method, path, body) {
  const res = await fetch(`${ORACLE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(KEY ? { 'X-Sidecar-Key': KEY } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  if (!res.ok) {
    console.error(`oracle ${res.status}:`, JSON.stringify(json).slice(0, 400));
    process.exit(1);
  }
  return json;
}

const HELP = `oracle:ask — consulta al predictor/oráculo (:8087)

  status                     Estado del business oracle (accuracy, pending, outcomes)
  predict --metric M --value V [--horizon DAYS] [--project P]
                             Registra una predicción (vuelve id para reportar outcome)
  outcomes [--limit N]       Outcomes reportados
  report --metric M --value V --period YYYY-MM [--project P] [--source TXT]
                             Reporta un outcome real (cierra el loop de aprendizaje)
`;

if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log(HELP);
  process.exit(0);
}

try {
  if (cmd === 'status') {
    const domain = flag('domain');
    const path = domain
      ? `/api/v1/business/oracle/status?domain=${encodeURIComponent(domain)}`
      : '/api/v1/business/oracle/status';
    const data = await call('GET', path);
    // Resumen legible + JSON completo en .harness si se pide
    console.log(JSON.stringify({
      domain: data.domain,
      accuracy_pct: data.accuracy?.prediction_accuracy_pct,
      real_outcomes: data.calibration?.real_outcomes_resolved ?? data.real_outcomes_resolved,
      pending_total: data.pending_total,
      supported_metrics: data.supported_metrics?.slice(0, 10),
    }, null, 2));
  } else if (cmd === 'predict') {
    const metric = flag('metric');
    const value = Number(flag('value'));
    const horizon = Number(flag('horizon') ?? 30);
    const project = flag('project') ?? 'byebut';
    if (!metric || Number.isNaN(value)) {
      console.error('predict requiere --metric y --value numérico');
      process.exit(1);
    }
    const data = await call('POST', '/api/v1/business/predictions', {
      metric, predicted_value: value, horizon_days: horizon, project_id: project,
    });
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === 'outcomes') {
    const limit = flag('limit') ?? 10;
    const data = await call('GET', `/api/v1/business/outcomes?limit=${limit}`);
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === 'report') {
    const metric = flag('metric');
    const value = Number(flag('value'));
    const period = flag('period') ?? new Date().toISOString().slice(0, 7);
    const project = flag('project') ?? 'byebut';
    const source = flag('source') ?? 'oracle:ask cli';
    if (!metric || Number.isNaN(value)) {
      console.error('report requiere --metric y --value numérico');
      process.exit(1);
    }
    const data = await call('POST', '/api/v1/business/outcomes', {
      metric, value, period, project_id: project, source,
    });
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.error(`comando desconocido: ${cmd}\n`);
    console.log(HELP);
    process.exit(1);
  }
} catch (e) {
  console.error('oracle inalcanzable o error:', e.message);
  console.error('Si está caído: declararlo como oracle_unavailable y seguir con disco (regla oracle-first §2).');
  process.exit(1);
}
