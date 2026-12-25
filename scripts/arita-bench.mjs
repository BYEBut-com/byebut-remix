#!/usr/bin/env node
/**
 * arita-bench.mjs — El "cronómetro" de Arita (docs/ARITA_ROBOTICS_2026-12-19.md, Fase 0).
 *
 * Mide la velocidad REAL del stack ByeBut contra endpoints vivos — nada de
 * métricas auto-reportadas. Equivalente al "juez con cronómetro" que les
 * falta a los robots del video: acá los números los produce este script
 * corriendo contra los servicios, no una empresa presumiendo.
 *
 * Suite "arita-100m":
 *   reflejos   — latencia /health (o /live) de los 10 sidecars Rust, N corridas
 *   cerebro    — POST :8084 /api/v1/subagents/smoke (10 sondas, wall_ms por agente)
 *   enjambre   — GET :8084 /api/v1/autonomous/events (event bus: execs, success_rate)
 *   web        — Express :3102 + landing :300x (latencia HTTP)
 *   datos      — TCP connect a Postgres :54322 y Redis :6379 (sin auth, solo RTT)
 *
 * Uso:
 *   node scripts/arita-bench.mjs              # reporte humano + JSON + MD
 *   node scripts/arita-bench.mjs --json       # solo JSON a stdout
 *   node scripts/arita-bench.mjs --quick      # salta la suite smoke (lenta ~60s)
 *   node scripts/arita-bench.mjs --runs 10    # corridas por sonda (default 5)
 *
 * Salidas:
 *   .agents/data/arita/scoreboard.json        — último resultado (latest)
 *   .agents/data/arita/bench-<isodate>.json   — histórico inmutable
 *   docs/ARITA_SCOREBOARD.md                  — regenerado en cada corrida
 */

import { request } from 'node:http';
import { connect } from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from './setup/dev.mjs';
import { sidecarSignatureHeaders } from './lib/sidecar-sign.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, '.agents', 'data', 'arita');
const MD_PATH = join(ROOT, 'docs', 'ARITA_SCOREBOARD.md');

const JSON_OUT = process.argv.includes('--json');
const QUICK = process.argv.includes('--quick');
const RUNS = Math.max(1, parseInt(argValue('--runs') ?? '5', 10) || 5);
const AUTONOMOUS = 'http://127.0.0.1:8084';
const EXPRESS = 'http://127.0.0.1:3102';
const LANDING_PORTS = [3100, 3101, 3000, 3001];

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : null;
}

function readEnvValue(key) {
  if (process.env[key]) return process.env[key];
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const line = env.split('\n').find((l) => l.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '') : null;
  } catch {
    return null;
  }
}

const SIDECAR_KEY = readEnvValue('SIDECAR_API_KEY');

// ---------- probes ----------

function httpProbe(url, { method = 'GET', headers = {}, body = null, timeoutMs = 8000 } = {}) {
  return new Promise((resolveOk) => {
    const started = Date.now();
    const payload = body ? JSON.stringify(body) : null;
    const req = request(url, {
      method,
      timeout: timeoutMs,
      headers: {
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
        ...(headers['x-sidecar-key']
          ? sidecarSignatureHeaders(method, url, headers['x-sidecar-key'])
          : {}),
    } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolveOk({ ok: res.statusCode === 200, status: res.statusCode, ms: Date.now() - started, body: data }));
    });
    req.on('timeout', () => { req.destroy(); resolveOk({ ok: false, status: 0, ms: Date.now() - started, error: 'timeout' }); });
    req.on('error', (e) => resolveOk({ ok: false, status: 0, ms: Date.now() - started, error: e.code || e.message }));
    if (payload) req.write(payload);
    req.end();
  });
}

function tcpConnectProbe(host, port, timeoutMs = 3000) {
  return new Promise((resolveOk) => {
    const started = Date.now();
    const sock = connect({ host, port });
    const done = (ok, extra = '') => { sock.destroy(); resolveOk({ ok, ms: Date.now() - started, detail: extra }); };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false, 'timeout'));
    sock.once('error', (e) => done(false, e.code || e.message));
  });
}

function pct(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function probeN(fn, n) {
  const results = [];
  for (let i = 0; i < n; i++) results.push(await fn());
  const oks = results.filter((r) => r.ok);
  const ms = results.map((r) => r.ms).sort((a, b) => a - b);
  return {
    runs: n,
    ok: oks.length,
    fail: results.length - oks.length,
    p50_ms: pct(ms, 50),
    p95_ms: pct(ms, 95),
    max_ms: ms.length ? ms[ms.length - 1] : null,
    last_error: oks.length === results.length ? null : (results.find((r) => !r.ok)?.error || `http ${results.find((r) => !r.ok)?.status}`),
  };
}

// ---------- suites ----------

async function suiteReflejos() {
  const out = {};
  for (const svc of SIDECARS) {
    // /live si existe (liveness barato), si no /health — igual que session-check
    const live = svc.health.replace(/\/health\/?$/, '/live');
    const first = await httpProbe(live, { timeoutMs: 3000 });
    const url = first.ok ? live : svc.health;
    out[svc.name] = { port: svc.port, ...(await probeN(() => httpProbe(url, { timeoutMs: 5000 }), RUNS)), url };
  }
  return out;
}

async function suiteSweep() {
  // Un solo tick simultáneo sobre los 10 sidecars — el "bailado" de Arita.
  // skew_ms = max(ms) - min(ms) entre respuestas: la deriva del enjambre
  // en una misma onda. Spec Fase 2 (docs/ARITA_SPEC.md).
  const t0 = Date.now();
  const results = await Promise.all(
    SIDECARS.map(async (svc) => {
      const live = svc.health.replace(/\/health\/?$/, '/live');
      const first = await httpProbe(live, { timeoutMs: 3000 });
      const url = first.ok ? live : svc.health;
      const r = await httpProbe(url, { timeoutMs: 5000 });
      return { name: svc.name, port: svc.port, ok: r.ok, ms: r.ms };
    })
  );
  const oks = results.filter((r) => r.ok);
  const mss = oks.map((r) => r.ms);
  const skew = mss.length ? Math.max(...mss) - Math.min(...mss) : null;
  return {
    tick_wall_ms: Date.now() - t0,
    up: oks.length,
    total: results.length,
    skew_ms: skew,
    slowest: oks.length ? oks.reduce((a, b) => (a.ms > b.ms ? a : b)) : null,
    results,
  };
}

async function suiteCerebro() {
  if (QUICK || !SIDECAR_KEY) return { skipped: QUICK ? 'quick' : 'sin SIDECAR_API_KEY' };
  const res = await httpProbe(`${AUTONOMOUS}/api/v1/subagents/smoke`, {
    method: 'POST',
    headers: { 'x-sidecar-key': SIDECAR_KEY },
    body: {},
    timeoutMs: 120000,
  });
  if (!res.ok) return { error: `smoke http ${res.status}: ${res.body?.slice(0, 200)}` };
  let parsed;
  try { parsed = JSON.parse(res.body); } catch { return { error: 'smoke: json inválido' }; }
  const agents = (parsed.results || []).map((r) => ({
    agent: r.agent || r.name || '?',
    ok: !!r.ok,
    wall_ms: r.wall_ms ?? null,
    error: r.error || null,
  }));
  const walls = agents.map((a) => a.wall_ms).filter((w) => typeof w === 'number').sort((a, b) => a - b);
  return {
    total: parsed.total ?? agents.length,
    passed: parsed.passed ?? agents.filter((a) => a.ok).length,
    failed: parsed.failed ?? agents.filter((a) => !a.ok).length,
    wall_ms: res.ms,
    agent_p50_ms: pct(walls, 50),
    agent_p95_ms: pct(walls, 95),
    agent_max_ms: walls.length ? walls[walls.length - 1] : null,
    agents,
  };
}

async function suiteEnjambre() {
  if (!SIDECAR_KEY) return { skipped: 'sin SIDECAR_API_KEY' };
  const res = await httpProbe(`${AUTONOMOUS}/api/v1/autonomous/events`, {
    headers: { 'x-sidecar-key': SIDECAR_KEY },
    timeoutMs: 8000,
  });
  if (!res.ok) return { error: `events http ${res.status}` };
  try {
    const j = JSON.parse(res.body);
    return { raw_keys: Object.keys(j), ...j };
  } catch {
    return { raw: res.body.slice(0, 500) };
  }
}

async function suiteWeb() {
  const out = {};
  out.express = await probeN(() => httpProbe(`${EXPRESS}/health`, { timeoutMs: 5000 }), RUNS);
  for (const port of LANDING_PORTS) {
    const r = await httpProbe(`http://127.0.0.1:${port}/`, { timeoutMs: 8000 });
    if (r.status) { out.landing = { port, ...r }; break; }
    if (port === LANDING_PORTS[LANDING_PORTS.length - 1]) out.landing = { ok: false, error: 'ningún puerto landing responde' };
  }
  return out;
}

async function suiteDatos() {
  return {
    postgres_54322: await probeN(() => tcpConnectProbe('127.0.0.1', 54322), RUNS),
    redis_6379: await probeN(() => tcpConnectProbe('127.0.0.1', 6379), RUNS),
  };
}

// ---------- agregación / salida ----------

function grade(scoreboard) {
  // "velocidad relativa" — p95 de health sidecars + smoke wall_ms + skew sweep
  const lat = Object.values(scoreboard.reflejos || {}).map((r) => r.p95_ms).filter(Boolean);
  const smokeP95 = scoreboard.cerebro?.agent_p95_ms;
  const g = {
    reflejos_p95_ms: pct(lat.sort((a, b) => a - b), 95),
    smoke_agent_p95_ms: smokeP95,
    sweep_skew_ms: scoreboard.sweep?.skew_ms ?? null,
  };
  g.note = 'Comparar contra baseline previo — el valor absoluto no dice nada sin historia.';
  return g;
}

function renderMd(sb) {
  const lines = [];
  lines.push('# ARITA Scoreboard — métricas verificadas del stack');
  lines.push('');
  lines.push(`> Generado por \`scripts/arita-bench.mjs\` el ${sb.timestamp} — ${sb.runs} corridas por sonda.`);
  lines.push('> Números medidos contra endpoints vivos. No auto-reportados. Regenerar: `npm run arita:bench`.');
  lines.push('');
  lines.push('## Reflejos (latencia /health por sidecar)');
  lines.push('');
  lines.push('| Sidecar | Puerto | p50 ms | p95 ms | max ms | estado |');
  lines.push('|---|---|---|---|---|---|');
  for (const [name, r] of Object.entries(sb.reflejos || {})) {
    lines.push(`| ${name} | ${r.port} | ${r.p50_ms ?? '—'} | ${r.p95_ms ?? '—'} | ${r.max_ms ?? '—'} | ${r.fail ? `❌ ${r.last_error}` : '✅'} |`);
  }
  lines.push('');
  const sw = sb.sweep;
  if (sw) {
    lines.push('## Sweep (tick simultáneo — skew del enjambre)');
    lines.push('');
    lines.push(`- ${sw.up}/${sw.total} sidecars respondieron en ${sw.tick_wall_ms}ms · **skew ${sw.skew_ms ?? '—'}ms**`);
    if (sw.slowest) lines.push(`- más lento: ${sw.slowest.name} (${sw.slowest.ms}ms)`);
    lines.push('');
  }
  const c = sb.cerebro || {};
  lines.push('## Cerebro (smoke de agentes :8084)');
  lines.push('');
  if (c.skipped) lines.push(`_omitido (${c.skipped})_`);
  else if (c.error) lines.push(`_error: ${c.error}_`);
  else {
    lines.push(`- Sondas: **${c.passed}/${c.total}** ok · wall total ${c.wall_ms}ms · agent p50 ${c.agent_p50_ms}ms · p95 ${c.agent_p95_ms}ms · max ${c.agent_max_ms}ms`);
    lines.push('');
    lines.push('| Agente | wall_ms | estado |');
    lines.push('|---|---|---|');
    for (const a of c.agents || []) lines.push(`| ${a.agent} | ${a.wall_ms ?? '—'} | ${a.ok ? '✅' : `❌ ${a.error || ''}`} |`);
  }
  lines.push('');
  lines.push('## Web');
  lines.push('');
  const w = sb.web || {};
  if (w.express) lines.push(`- Express :3102 — p50 ${w.express.p50_ms}ms · p95 ${w.express.p95_ms}ms · fallos ${w.express.fail}`);
  if (w.landing) lines.push(`- Landing :${w.landing.port} — ${w.landing.ok ? `HTTP ${w.landing.status} en ${w.landing.ms}ms` : `❌ ${w.landing.error || w.landing.status}`}`);
  lines.push('');
  lines.push('## Datos (TCP connect RTT)');
  lines.push('');
  const d = sb.datos || {};
  for (const [k, v] of Object.entries(d)) lines.push(`- ${k} — p50 ${v.p50_ms}ms · p95 ${v.p95_ms}ms · ${v.fail ? `❌ ${v.last_error}` : '✅'}`);
  lines.push('');
  lines.push('## Enjambre (event bus :8084)');
  lines.push('');
  const e = sb.enjambre || {};
  if (e.skipped) lines.push(`_omitido (${e.skipped})_`);
  else if (e.error) lines.push(`_error: ${e.error}_`);
  else lines.push('```json\n' + JSON.stringify(e, null, 1).slice(0, 2000) + '\n```');
  lines.push('');
  lines.push('---');
  lines.push('_Histórico: `.agents/data/arita/bench-*.json`_');
  return lines.join('\n') + '\n';
}

// ---------- main ----------

const started = Date.now();
const [reflejos, sweep, cerebro, enjambre, web, datos] = await Promise.all([
  suiteReflejos(),
  suiteSweep(),
  suiteCerebro(),
  suiteEnjambre(),
  suiteWeb(),
  suiteDatos(),
]);

const scoreboard = {
  schema: 'arita-scoreboard/v1',
  timestamp: new Date().toISOString(),
  runs_per_probe: RUNS,
  quick: QUICK,
  wall_ms_total: Date.now() - started,
  reflejos,
  sweep,
  cerebro,
  enjambre,
  web,
  datos,
  grade: grade({ reflejos, cerebro, sweep }),
};

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
const stamp = scoreboard.timestamp.replace(/[:.]/g, '-');
writeFileSync(join(DATA_DIR, `bench-${stamp}.json`), JSON.stringify(scoreboard, null, 1));
writeFileSync(join(DATA_DIR, 'scoreboard.json'), JSON.stringify(scoreboard, null, 1));
writeFileSync(MD_PATH, renderMd(scoreboard));

if (JSON_OUT) {
  console.log(JSON.stringify(scoreboard, null, 1));
} else {
  console.log(`=== Arita Bench — ${scoreboard.timestamp} ===`);
  const up = Object.values(reflejos).filter((r) => !r.fail).length;
  console.log(`reflejos: ${up}/${Object.keys(reflejos).length} sidecars OK`);
  for (const [n, r] of Object.entries(reflejos)) {
    console.log(`  ${r.fail ? '❌' : '✅'} ${n.padEnd(28)} p50=${r.p50_ms}ms p95=${r.p95_ms}ms`);
  }
  if (sweep) console.log(`sweep: ${sweep.up}/${sweep.total} en ${sweep.tick_wall_ms}ms · skew=${sweep.skew_ms}ms`);
  if (cerebro.skipped) console.log(`cerebro: omitido (${cerebro.skipped})`);
  else if (cerebro.error) console.log(`cerebro: ❌ ${cerebro.error}`);
  else console.log(`cerebro: ${cerebro.passed}/${cerebro.total} sondas ok · agent p95=${cerebro.agent_p95_ms}ms`);
  if (web.express) console.log(`web: express p95=${web.express.p95_ms}ms · landing ${web.landing?.ok ? `ok :${web.landing.port}` : 'down'}`);
  for (const [k, v] of Object.entries(datos)) console.log(`datos: ${k} p50=${v.p50_ms}ms ${v.fail ? '❌' : '✅'}`);
  console.log(`\nscoreboard → ${MD_PATH}`);
  console.log(`json → .agents/data/arita/scoreboard.json (+ bench-${stamp}.json)`);
}
