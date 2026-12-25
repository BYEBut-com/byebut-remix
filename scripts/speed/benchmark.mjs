#!/usr/bin/env node
/**
 * speed/benchmark.mjs — benchmark de latencias end-to-end del swarm.
 *
 * Mide dos capas:
 *   1. health probes  — GET /health de cada sidecar (barato, aislado)
 *   2. agent executes — POST /api/v1/subagents/execute (path completo:
 *      auth → routing → gate → agente → respuesta)
 *
 * Cada medición se compara contra un SLO declarado; las violaciones se
 * reportan. Resultados se agregan a .agents/data/speed_ledger.jsonl para
 * alimentar el predictor (timing_prediction) y detectar regresiones.
 *
 * Uso:
 *   node scripts/speed/benchmark.mjs [--iters N] [--json] [--no-ledger]
 *                                    [--only health|agents|burst]
 */
import { readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const env = {};
for (const l of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
  const m = l.replace(/\r$/, '').match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const KEY = env.SIDECAR_API_KEY || '';
const VC = env.BYEBUT_AGENT_VC || '';

const args = process.argv.slice(2);
const ITERS = parseInt(args[args.indexOf('--iters') + 1] || '3', 10) || 3;
const JSON_OUT = args.includes('--json');
const NO_LEDGER = args.includes('--no-ledger');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

// ── Inventario de servicios (misma lista que session-check/dev.mjs) ──
// probe: '/live' = liveness barata (sin deps); '/health' = readiness profunda
// (sidecar-core consulta Postgres + media-sidecar → ~330ms por diseño).
const SERVICES = [
  { name: 'byebut-sidecar', port: 8080, probe: '/health' },
  { name: 'rust-media-sidecar', port: 8083, probe: '/live' },
  { name: 'rust-autonomous-sidecar', port: 8084, probe: '/live' },
  { name: 'rust-autonomous-sidecar-green', port: 9084, probe: '/live' },
  { name: 'rust-ws-server', port: 8085, probe: '/health' },
  { name: 'rust-prediction-sidecar', port: 8087, probe: '/live' },
  { name: 'rust-game-dev-sidecar', port: 8090, probe: '/health' },
  { name: 'rust-sidecar-core', port: 8091, probe: '/live' },
  { name: 'rust-dev-core-gateway', port: 4040, probe: '/live' },
  { name: 'rust-llm-sidecar', port: 8092, probe: '/live' },
  // Python + faster-whisper: /health consulta estado del modelo — más
  // pesado que un sidecar Rust; SLO propio en vez de violación permanente.
  { name: 'byebut-stt-server', port: 8095, probe: '/health', slo_ms: 500 },
];

// ── SLOs (ms) — la razón de ser del benchmark. Ajustar con evidencia. ──
const SLO = {
  health: 200,               // un /health debería responder en <200ms
  agent_execute_e2e: 8000,   // POST execute → respuesta (agentes rápidos)
  repo_profile_e2e: 5000,    // profiler full sobre Órbita medido ~1.4s
};

// ── Probes de agente (path completo del swarm) ──
const AUTONOMOUS = 'http://127.0.0.1:8084';
const AGENT_PROBES = [
  {
    id: 'repo_profile_orbita_fast',
    slo_ms: SLO.repo_profile_e2e,
    body: {
      background: false,
      agent_name: 'RepoProfilerAgent',
      task_type: 'repo_profile',
      parameters: { workspace: 'orbita', mode: 'fast' },
    },
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function probe(url, opts = {}, timeoutMs = 10000) {
  const t0 = performance.now();
  try {
    const res = await signedFetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
    const ms = performance.now() - t0;
    return { ok: res.ok, status: res.status, ms };
  } catch (e) {
    return { ok: false, status: 0, ms: performance.now() - t0, error: e.message };
  }
}

async function healthAll() {
  const rows = [];
  for (const svc of SERVICES) {
    const url = `http://127.0.0.1:${svc.port}${svc.probe}`;
    const samples = [];
    let last = null;
    let via = svc.probe;
    for (let i = 0; i < ITERS; i++) {
      last = await probe(url);
      // Fallback: si /live no existe en este servicio, usar /health.
      if (last.status === 404 && svc.probe === '/live') {
        via = '/health';
        last = await probe(`http://127.0.0.1:${svc.port}/health`);
      }
      if (last.ok) samples.push(last.ms);
      if (i < ITERS - 1) await sleep(150);
    }
    const med = pct(samples, 50);
    rows.push({
      kind: 'live', id: svc.name, port: svc.port, via,
      ok: last.ok, status: last.status,
      ms_min: samples.length ? Math.min(...samples) : null,
      ms_med: med, ms_max: samples.length ? Math.max(...samples) : null,
      slo_ms: svc.slo_ms ?? SLO.health,
      violation: med != null && med > (svc.slo_ms ?? SLO.health),
      error: last.error || null,
    });
    // Segunda sonda informativa: /health profundo donde existe /live —
    // cuantifica el costo de readiness (deps de red) vs liveness.
    if (via === '/live') {
      const deep = await probe(`http://127.0.0.1:${svc.port}/health`, {}, 10000);
      rows.push({
        kind: 'health_deep', id: `${svc.name} (/health)`, port: svc.port, via: '/health',
        ok: deep.ok, status: deep.status,
        ms_min: deep.ms, ms_med: deep.ms, ms_max: deep.ms,
        slo_ms: null, violation: false,
        detail: `readiness con deps — sin SLO (informativo)`,
        error: deep.error || null,
      });
    }
  }
  return rows;
}

async function burstHealth() {
  // Todos los probes de latencia en paralelo — mide contención real del host.
  const t0 = performance.now();
  const results = await Promise.all(
    SERVICES.map(async (svc) => {
      const r = await probe(`http://127.0.0.1:${svc.port}${svc.probe}`, {}, 8000);
      return { id: svc.name, ...r };
    })
  );
  const total = performance.now() - t0;
  const oks = results.filter((r) => r.ok).length;
  const worst = results.reduce((a, b) => (b.ms > (a?.ms ?? -1) ? b : a), null);
  return {
    kind: 'burst', id: 'health_parallel',
    ok: oks === SERVICES.length, status: `${oks}/${SERVICES.length}`,
    ms_med: total, ms_max: worst?.ms ?? null,
    slo_ms: null, violation: false,
    detail: `peor: ${worst?.id} ${worst?.ms?.toFixed(0)}ms`,
  };
}

async function agentProbes() {
  const rows = [];
  for (const p of AGENT_PROBES) {
    const samples = [];
    let last = null;
    for (let i = 0; i < ITERS; i++) {
      last = await probe(`${AUTONOMOUS}/api/v1/subagents/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-sidecar-key': KEY,
          ...(VC ? { 'x-agent-vc': VC } : {}),
        },
        body: JSON.stringify(p.body),
      }, 30000);
      // El body puede ser grande; solo.status + ms importan para latencia.
      if (last.ok) samples.push(last.ms);
      if (i < ITERS - 1) await sleep(500);
    }
    const med = pct(samples, 50);
    rows.push({
      kind: 'agent', id: p.id,
      ok: last.ok, status: last.status,
      ms_min: samples.length ? Math.min(...samples) : null,
      ms_med: med, ms_max: samples.length ? Math.max(...samples) : null,
      slo_ms: p.slo_ms,
      violation: med != null && med > p.slo_ms,
      error: last.error || null,
    });
  }
  return rows;
}

function printTable(rows) {
  const head = ['kind', 'id', 'ok', 'med_ms', 'min', 'max', 'slo', 'verdict'];
  const widths = [6, 30, 4, 9, 9, 9, 9, 9];
  const fmt = (vals) => vals.map((v, i) => String(v ?? '-').padEnd(widths[i])).join(' ');
  console.log(fmt(head));
  console.log(widths.map((w) => '-'.repeat(w)).join(' '));
  for (const r of rows) {
    console.log(fmt([
      r.kind, r.id, r.ok ? 'ok' : 'FAIL',
      r.ms_med != null ? r.ms_med.toFixed(0) : null,
      r.ms_min != null ? r.ms_min.toFixed(0) : null,
      r.ms_max != null ? r.ms_max.toFixed(0) : null,
      r.slo_ms ?? (r.detail ? 'burst' : null),
      r.violation ? 'VIOLATION' : r.ok ? 'ok' : 'FAIL',
    ]));
    if (r.detail) console.log(`        ${r.detail}`);
    if (r.error) console.log(`        error: ${r.error}`);
  }
}

const rows = [];
if (!ONLY || ONLY === 'health') rows.push(...await healthAll());
if (!ONLY || ONLY === 'burst') rows.push(await burstHealth());
if (!ONLY || ONLY === 'agents') rows.push(...await agentProbes());

const violations = rows.filter((r) => r.violation);
const fails = rows.filter((r) => !r.ok);

if (JSON_OUT) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), iters: ITERS, rows }, null, 2));
} else {
  console.log(`\nspeed benchmark — ${ITERS} iters/probe — ${new Date().toISOString()}\n`);
  printTable(rows);
  console.log(`\n${rows.length} probes · ${violations.length} violaciones de SLO · ${fails.length} fallos`);
  if (violations.length) {
    console.log('SLO violados:');
    for (const v of violations) console.log(`  - ${v.id}: med ${v.ms_med?.toFixed(0)}ms > slo ${v.slo_ms}ms`);
  }
}

if (!NO_LEDGER) {
  const dir = join(ROOT, '.agents/data');
  mkdirSync(dir, { recursive: true });
  const ledger = join(dir, 'speed_ledger.jsonl');
  for (const r of rows) {
    appendFileSync(ledger, JSON.stringify({ ts: new Date().toISOString(), ...r }) + '\n');
  }
  if (!JSON_OUT) console.log(`ledger: .agents/data/speed_ledger.jsonl (+${rows.length} filas)`);
}

process.exit(fails.length ? 1 : 0);
