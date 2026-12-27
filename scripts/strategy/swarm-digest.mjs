#!/usr/bin/env node
/**
 * swarm-digest.mjs — runner del SwarmDigestAgent (:8084).
 *
 * Dispara POST /api/v1/subagents/execute {agent_name:'SwarmDigestAgent'}
 * que sintetiza los learnings/outcomes nuevos del canonical battery +
 * duo reports en un digest (.agents/data/swarm-digest.json +
 * reports/swarm-digest-<ts>.json). El resultado vuelve a la battery vía
 * battery_hook → cierra el loop learn→plan→execute→learn.
 *
 * Auth: X-Sidecar-Key (.env) + x-agent-vc. Si no hay VC en env
 * (BYEBUT_AGENT_VC / BYEBUT_AGENT_VC_INTERNAL), auto-emite uno vía
 * POST :8080/api/vc/agents/issue (ensure=true) y lo cachea en
 * .local-runtime/swarm-digest-vc.json (gitignored).
 *
 * Uso: node scripts/strategy/swarm-digest.mjs [--lookback-hours N]
 *      [--no-write] (dry-run: no mueve watermark ni escribe reportes)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAutonomousSidecarBaseUrl } from '../setup/active-sidecar-url.mjs';
import {
  collectPredictionAccuracy,
  persistPredictionAccuracy,
} from '../metrics/prediction-accuracy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const BASE = resolveAutonomousSidecarBaseUrl({
  root: ROOT,
  explicitUrl: process.env.BYEBUT_SIDECAR_URL,
  envUrl: process.env.RUST_AUTONOMOUS_SIDECAR_URL,
});
const VC_ISSUER = (process.env.BYEBUT_VC_ISSUER_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC_CACHE = path.join(ROOT, '.local-runtime', 'swarm-digest-vc.json');

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function httpJson(url, { method = 'GET', headers = {}, body, timeoutMs = 60_000 } = {}) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-json */ }
  return { status: response.status, json, text };
}

async function ensureVc() {
  const envVc = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
  if (envVc) return envVc;
  if (existsSync(VC_CACHE)) {
    try {
      const cached = JSON.parse(readFileSync(VC_CACHE, 'utf8'));
      if (cached?.vc) return cached.vc;
    } catch { /* re-issue */ }
  }
  if (!KEY) throw new Error('SIDECAR_API_KEY ausente — no se puede emitir VC');
  const res = await httpJson(`${VC_ISSUER}/api/vc/agents/issue`, {
    method: 'POST',
    headers: { 'X-Sidecar-Key': KEY },
    body: {
      name: 'SwarmDigestScheduler',
      allowed_scopes: ['subagents:execute', 'subagents:read'],
      ensure: true,
    },
    timeoutMs: 30_000,
  });
  const vc = res.json?.verifiable_credential;
  if (res.status !== 200 || !vc) {
    throw new Error(`VC issue falló HTTP ${res.status}: ${(res.text || '').slice(0, 300)}`);
  }
  mkdirSync(path.dirname(VC_CACHE), { recursive: true });
  writeFileSync(VC_CACHE, JSON.stringify({ vc, issued_at: new Date().toISOString() }));
  return Buffer.from(JSON.stringify(vc), 'utf8').toString('base64url');
}

async function main() {
  const lookback = Number(argValue('--lookback-hours') || process.env.SWARM_DIGEST_LOOKBACK_HOURS || 24);
  const dryRun = process.argv.includes('--no-write');
  const vcB64 = await ensureVc();
  const headers = { 'X-Sidecar-Key': KEY, 'x-agent-vc': vcB64 };

  const res = await httpJson(`${BASE}/api/v1/subagents/execute`, {
    method: 'POST',
    headers,
    body: {
      agent_name: 'SwarmDigestAgent',
      task_type: 'swarm_digest',
      parameters: {
        lookback_hours: lookback,
        write_report: !dryRun,
        update_state: !dryRun,
        nervio_intent: dryRun ? 'read' : 'write',
        ...(dryRun ? {} : {
          write_paths: [
            '.agents/data/swarm-digest-state.json',
            '.agents/data/swarm-digest.json',
            'reports',
          ],
        }),
      },
    },
    timeoutMs: 120_000,
  });

  // Consumidor de analytics-engine (:8093): accuracy de predicciones sobre
  // prediction_exec. Se persiste el snapshot y se embebe en el reporte —
  // fail-soft: si el engine está caído, el digest sigue sin él.
  let predictionAccuracy = null;
  try {
    predictionAccuracy = await collectPredictionAccuracy({
      days: Number(process.env.PREDICTION_ACCURACY_DAYS || 7),
    });
    if (!dryRun) persistPredictionAccuracy(predictionAccuracy);
  } catch (e) {
    predictionAccuracy = { error: String(e?.message || e) };
  }

  const out = {
    ts: new Date().toISOString(),
    base: BASE,
    http_status: res.status,
    success: res.json?.success ?? false,
    agent: res.json?.agent_name ?? null,
    error: res.json?.error ?? null,
    prediction_accuracy: predictionAccuracy
      ? {
          predictions: predictionAccuracy.totals?.predictions ?? null,
          success_rate: predictionAccuracy.totals?.success_rate ?? null,
          top_methods: (predictionAccuracy.by_method ?? []).slice(0, 5).map((m) => ({
            method_id: m.method_id,
            n: m.n,
            success_rate: m.success_rate,
          })),
          error: predictionAccuracy.error ?? null,
        }
      : null,
    digest_summary: res.json?.result
      ? {
          new_records: res.json.result?.canonical?.new_records,
          verified_ratio: res.json.result?.canonical?.verified_ratio,
          duo: res.json.result?.duo,
          recommendations: res.json.result?.recommendations,
        }
      : null,
  };

  const reportsDir = path.join(ROOT, 'reports');
  mkdirSync(reportsDir, { recursive: true });
  const stamp = out.ts.replace(/[:.]/g, '-');
  const reportPath = path.join(reportsDir, `swarm-digest-run-${stamp}.json`);
  writeFileSync(reportPath, JSON.stringify({ ...out, raw: res.json }, null, 2));
  console.log(JSON.stringify({ ...out, reportPath }, null, 2));
  if (!out.success) process.exit(1);
}

main().catch((e) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), error: e.message }));
  process.exit(1);
});
