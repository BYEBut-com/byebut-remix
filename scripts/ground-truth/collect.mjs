#!/usr/bin/env node
/**
 * collect.mjs — Ground Truth Engine de ByeBut.
 *
 * Pipeline determinista que mide el repo de verdad y produce la única
 * valuación canónica del proyecto. Regla de oro: solo métricas con
 * status "verified" entran a las fórmulas. Todo lo demás queda
 * etiquetado claimed/dead/simulated y fuera de la cuenta.
 *
 * Sensores:
 *   S1 repo-metrics     — archivos + líneas por área (disco)
 *   S2 valuation-engine — specs/byebut-technical-financial-valuation (dist/main.js analyze --json)
 *   S3 wiring           — último reports/wiring-audit-*.json
 *   S4 envmesh          — último reports/envmesh-*.json
 *   S5 doc-freshness    — último reports/doc-freshness-*.json
 *   S6 runtime          — GET /health de los 8 sidecars/servicios vivos
 *   S7 pricing          — packages/pricing/src/constants.ts (SSOT)
 *   S8 billing-live     — Supabase PostgREST (billing_ledger → ARR/MRR medido)
 *   S9 deploy-live      — probes HTTP a URLs de producción (env RAILWAY_*, FRONTEND_URL)
 *   S10 market-data     — research service del prediction sidecar (:8087)
 *   S11 ip-novelty      — .patent-forge/patent-report.json (rust-patent-forge)
 *
 * Config del proyecto evaluado: scripts/ground-truth/ground-truth.config.json
 * (áreas, servicios, tablas, wedges, parámetros de valuación). Override con
 * la env var GROUND_TRUTH_CONFIG=/ruta/al/archivo.json.
 *
 * Salidas:
 *   reports/ground-truth/ground-truth-<ts>.json   (snapshot completo)
 *   reports/VALUATION_LATEST.json                 (métricas canónicas + valuación)
 *   docs/VALUATION_CURRENT.md                     (reporte humano regenerable)
 *
 * Uso:
 *   node scripts/ground-truth/collect.mjs            # todo
 *   node scripts/ground-truth/collect.mjs --no-engine  # salta el motor TS (más rápido)
 *   node scripts/ground-truth/collect.mjs --json    # solo JSON a stdout
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Sensores externos (nuevos)
import { sensorDebtRisk } from './sensors/debt-risk.mjs';
import { sensorClaimsAudit } from './sensors/claims-audit.mjs';
import { sensorVerticalsReadiness } from './sensors/verticals-readiness.mjs';

// Calibración (FASE 2)
import { logPrediction, getCalibrationReport } from '../tasacion/calibrate.mjs';

// Hash-chain tamper-evident (FASE 3)
import { appendToChain, verifyChain } from '../tasacion/chain.mjs';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const DATE = new Date().toISOString().slice(0, 10);

const ARGS = process.argv.slice(2);
const argValue = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 && i + 1 < ARGS.length ? ARGS[i + 1] : null;
};
const NO_ENGINE = ARGS.includes('--no-engine');
const JSON_ONLY = ARGS.includes('--json');

function sanitizeProjectId(raw) {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'default';
}

// ─── Config del proyecto evaluado ────────────────────────────────────────────
// Todo lo específico de ByeBut vive en ground-truth.config.json (o en la ruta
// dada por GROUND_TRUTH_CONFIG). Si el archivo no existe o es inválido, se usan
// los defaults embebidos (= comportamiento histórico del engine).

const DEFAULT_AREAS = [
  ['rust-workspace', ['rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
    'rust-media-sidecar', 'rust-prediction-sidecar', 'rust-game-dev-sidecar',
    'rust-dev-core-gateway', 'rust-shared-modules', 'rust-intelligent-cache',
    'rust-patent-forge', 'ai_predictor', 'byebut-lab']],
  ['server-express', ['server']],
  ['frontend-next', ['landing-next']],
  ['packages', ['packages']],
  ['scripts', ['scripts']],
  ['contracts-solidity', ['contracts', 'blockchain']],
  ['specs', ['specs']],
  ['generated-apps', ['generated_apps']],
  ['crates-extra', ['crates']],
];

const DEFAULT_SERVICES = [
  ['rust-sidecar', 8080], ['rust-media-sidecar', 8083], ['rust-autonomous-sidecar', 8084],
  ['rust-prediction-sidecar', 8087], ['rust-sidecar-core', 8091], ['rust-game-dev-sidecar', 8090],
  ['rust-dev-core-gateway', 4040], ['express-server', 3102],
];

const DEFAULT_WEDGES = [
  {
    name: 'factcheck-b2b-api', status: 'candidate',
    arr_y1: { low: 0, mid: 12000, high: 60000 },
    arr_y2: { low: 0, mid: 120000, high: 480000 },
    arr_y3: { low: 0, mid: 480000, high: 1800000 },
    note: 'pipeline verificado + billing implementado; falta GTM',
  },
  {
    name: 'diana-spark-saas', status: 'candidate',
    arr_y1: { low: 0, mid: 24000, high: 96000 },
    arr_y2: { low: 0, mid: 180000, high: 720000 },
    arr_y3: { low: 0, mid: 720000, high: 2880000 },
    note: 'detectar+reparar ya existe; falta wrapper SaaS y auth por repo',
  },
  {
    name: 'family-subscriptions', status: 'candidate',
    arr_y1: { low: 0, mid: 36000, high: 240000 },
    arr_y2: { low: 0, mid: 240000, high: 1200000 },
    arr_y3: { low: 0, mid: 960000, high: 4800000 },
    note: 'pricing SSOT listo; falta conversión real y retención medida',
  },
  {
    name: 'cca-license', status: 'live',
    arr_y1: { low: 0, mid: 4900, high: 25000 },
    arr_y2: { low: 0, mid: 49000, high: 250000 },
    arr_y3: { low: 0, mid: 150000, high: 750000 },
    note: 'checkout real por MercadoPago; escala limitada por audiencia',
  },
  {
    name: 'bye-token', status: 'blocked',
    arr_y1: { low: 0, mid: 0, high: 0 },
    arr_y2: { low: 0, mid: 0, high: 0 },
    arr_y3: { low: 0, mid: 0, high: 0 },
    note: 'launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo',
  },
];

function loadProjectConfig() {
  const candidates = [
    process.env.GROUND_TRUTH_CONFIG,
    path.join(ENGINE_ROOT, 'scripts', 'ground-truth', 'ground-truth.config.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    const abs = path.isAbsolute(p) ? p : path.join(ENGINE_ROOT, p);
    if (!fs.existsSync(abs)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      return { path: abs, config: raw, loaded: true };
    } catch (e) {
      console.error(`ground-truth: config inválida en ${abs}: ${e.message} — usando defaults`);
    }
  }
  return { path: null, config: {}, loaded: false };
}

const PROJECT = loadProjectConfig();
const CFG = PROJECT.config || {};

// ─── Multi-tenant: proyecto evaluado + raíz escaneada ────────────────────────
// project_id:  --project <id> > GT_PROJECT > CFG.project_id|CFG.project.id > "default"
// scan_root:   --root <dir> > GT_ROOT > CFG.root > ENGINE_ROOT (repo evaluado;
//              los outputs caen en <scan_root>/reports — cada proyecto tiene
//              su propia valuación canónica).
const PROJECT_ID = sanitizeProjectId(
  argValue('--project') || process.env.GT_PROJECT || CFG.project_id || CFG.project?.id || 'default'
);
const SCAN_ROOT = path.resolve(
  ENGINE_ROOT,
  argValue('--root') || process.env.GT_ROOT || CFG.root || '.'
);
const IS_DEFAULT_PROJECT = PROJECT_ID === 'default';
const GT_DIR = path.join(SCAN_ROOT, 'reports', 'ground-truth');
const JSON_OUT = path.join(
  GT_DIR,
  `ground-truth-${TS}${IS_DEFAULT_PROJECT ? '' : `-${PROJECT_ID}`}.json`
);
const VALUATION_JSON = path.join(
  SCAN_ROOT, 'reports',
  IS_DEFAULT_PROJECT ? 'VALUATION_LATEST.json' : `VALUATION_LATEST.${PROJECT_ID}.json`
);
const VALUATION_MD = path.join(
  SCAN_ROOT, 'docs',
  IS_DEFAULT_PROJECT ? 'VALUATION_CURRENT.md' : `VALUATION_CURRENT.${PROJECT_ID}.md`
);

const AREAS = CFG.areas
  ? Object.entries(CFG.areas).map(([name, dirs]) => [name, dirs])
  : DEFAULT_AREAS;
const TEST_DIRS = Array.isArray(CFG.test_dirs) ? CFG.test_dirs
  : ['server', 'landing-next', 'rust-sidecar', 'rust-sidecar-core',
    'rust-autonomous-sidecar', 'rust-media-sidecar', 'rust-prediction-sidecar',
    'rust-shared-modules', 'packages', 'scripts'];
const SERVICES = Array.isArray(CFG.services)
  ? CFG.services.map((s) => [s.name, s.port, s.health_path || '/health'])
  : DEFAULT_SERVICES.map(([n, p]) => [n, p, '/health']);
const SUPABASE_TABLES = Array.isArray(CFG.supabase_tables)
  ? CFG.supabase_tables
  : ['cca_licenses', 'cca_purchases', 'subscriptions', 'subscription_events',
    'billing_ledger', 'wallet_transfers', 'bye_wallets'];
const BILLING_LEDGER_TABLE = CFG.billing_ledger_table || 'billing_ledger';
const PRICING_SOURCE = CFG.pricing_source || 'packages/pricing/src/constants.ts';
const VAL_PARAMS = {
  repl: CFG.valuation_params?.repl_usd_per_line || { low: 3, mid: 4.5, high: 6 },
  orphanWiredFactor: CFG.valuation_params?.orphan_wired_factor ?? 0.35,
  dcf: {
    discount: CFG.valuation_params?.dcf_discount ?? 0.20,
    margin: CFG.valuation_params?.dcf_margin ?? 0.70,
    years: CFG.valuation_params?.dcf_years ?? 3,
  },
};
const WEDGES = Array.isArray(CFG.wedges) ? CFG.wedges : DEFAULT_WEDGES;

/** Extrae SLOC del engine TS tolerando las distintas formas de salida (analyze/valorate). */
function engineSloc(data) {
  if (!data) return null;
  return data?.slocTotal ?? data?.analysis?.totalSloc ?? data?.sloc ?? data?.metrics?.totalSloc ?? null;
}

// ─── utilidades ──────────────────────────────────────────────────────────────

const SKIP_DIRS = new Set([
  'node_modules', 'target', '.git', '_attic', 'dist', 'build', '.next',
  'coverage', 'vendor', '__pycache__', '.turbo', 'out', '.vercel',
  'playwright-report', 'test-results', '.harness', 'logs', '.agents',
]);

const CODE_EXT = new Set([
  '.rs', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.sol', '.go',
  '.py', '.css', '.scss', '.html', '.vue', '.svelte', '.sh', '.ps1',
]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(p, out);
    } else if (CODE_EXT.has(path.extname(e.name).toLowerCase())) {
      out.push(p);
    }
  }
  return out;
}

function countLines(file) {
  try {
    const buf = fs.readFileSync(file);
    let n = 0;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
    return n + (buf.length && buf[buf.length - 1] !== 10 ? 1 : 0);
  } catch {
    return 0;
  }
}

function gitSha() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: SCAN_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}

function latestReport(prefix) {
  const dir = path.join(SCAN_ROOT, 'reports');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort();
  const f = files[files.length - 1];
  if (!f) return null;
  try {
    return { file: `reports/${f}`, data: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) };
  } catch {
    return { file: `reports/${f}`, data: null };
  }
}

// ─── S1: métricas de repo ────────────────────────────────────────────────────

function sensorRepoMetrics() {
  const areas = {};
  let totalFiles = 0, totalLines = 0;
  const byExt = {};

  for (const [name, dirs] of AREAS) {
    let files = 0, lines = 0;
    const extCount = {};
    for (const d of dirs) {
      const abs = path.join(SCAN_ROOT, d);
      if (!fs.existsSync(abs)) continue;
      for (const f of walk(abs)) {
        const ext = path.extname(f).toLowerCase();
        const lc = countLines(f);
        files++; lines += lc; totalFiles++; totalLines += lc;
        extCount[ext] = (extCount[ext] || 0) + lc;
        byExt[ext] = (byExt[ext] || 0) + lc;
      }
    }
    areas[name] = { files, lines, top_exts: Object.entries(extCount).sort((a, b) => b[1] - a[1]).slice(0, 5) };
  }

  // tests: archivos *.test.* / *_test.rs / tests/ dirs
  let testFiles = 0;
  for (const d of TEST_DIRS) {
    for (const f of walk(path.join(SCAN_ROOT, d))) {
      const b = path.basename(f);
      if (/\.(test|spec)\.[tj]sx?$/.test(b) || /_test\.rs$|\.test\.rs$|tests?\//.test(f)) testFiles++;
    }
  }

  return {
    sensor: 'repo-metrics', status: 'verified', measured_at: new Date().toISOString(),
    total_files: totalFiles, total_lines: totalLines,
    areas, by_ext: Object.fromEntries(Object.entries(byExt).sort((a, b) => b[1] - a[1])),
    test_files: testFiles,
  };
}

// ─── S2: motor de valuación TS (specs/) ─────────────────────────────────────

function sensorValuationEngine() {
  if (NO_ENGINE) return { sensor: 'valuation-engine', status: 'skipped', reason: '--no-engine' };
  const engineDir = CFG.valuation_engine_dir
    ? path.resolve(ENGINE_ROOT, CFG.valuation_engine_dir)
    : path.join(ENGINE_ROOT, 'specs', 'byebut-technical-financial-valuation');
  const main = path.join(engineDir, 'dist', 'main.js');
  if (!fs.existsSync(main)) {
    return { sensor: 'valuation-engine', status: 'unavailable', reason: 'dist/main.js no compilado' };
  }
  try {
    const out = execFileSync('node', [main, 'analyze', '--json', '--workspace', SCAN_ROOT], {
      cwd: engineDir, encoding: 'utf8', timeout: 300_000,
      stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
    });
    const json = JSON.parse(out);
    return { sensor: 'valuation-engine', status: 'verified', measured_at: new Date().toISOString(), data: json };
  } catch (e) {
    return {
      sensor: 'valuation-engine', status: 'degraded',
      reason: String(e.message || e).slice(0, 300),
      stderr: String(e.stderr || '').slice(-500),
    };
  }
}

// ─── S3–S5: reportes existentes ─────────────────────────────────────────────

function sensorReports() {
  const wiring = latestReport('wiring-audit-');
  const env = latestReport('envmesh-');
  const docs = latestReport('doc-freshness-');
  const pick = (r, keys) => {
    if (!r || !r.data) return { file: r?.file || null, status: 'missing' };
    const out = { file: r.file, status: 'verified', measured_at: r.data.timestamp || r.data.generated_at || null };
    for (const k of keys) if (r.data[k] !== undefined) out[k] = r.data[k];
    return out;
  };
  return {
    wiring: pick(wiring, ['summary', 'totals', 'express_routes', 'frontend_calls', 'missing_endpoints', 'env_vars', 'rust_orphans']),
    envmesh: pick(env, ['summary', 'totals', 'missing', 'undefined_only_default']),
    doc_freshness: pick(docs, ['summary', 'docs_stale', 'docs_broken_refs', 'docs_undated']),
  };
}

// ─── S6: runtime vivo ────────────────────────────────────────────────────────

async function sensorRuntime() {
  const results = [];
  await Promise.all(SERVICES.map(async ([name, port, healthPath]) => {
    const entry = { service: name, port, status: 'down' };
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(`http://127.0.0.1:${port}${healthPath}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        entry.status = 'up';
        try {
          const body = await res.json();
          entry.uptime_secs = body.uptime_secs ?? body.uptime ?? null;
          entry.subagents_count = body.subagents_count ?? null;
          entry.version = body.version ?? null;
        } catch { /* health sin JSON */ }
      } else entry.status = `http_${res.status}`;
    } catch { /* down */ }
    results.push(entry);
  }));
  results.sort((a, b) => a.port - b.port);
  return { sensor: 'runtime', status: 'verified', measured_at: new Date().toISOString(), services: results };
}

// ─── S7: pricing SSOT ────────────────────────────────────────────────────────

function sensorPricing() {
  const file = path.join(SCAN_ROOT, PRICING_SOURCE);
  if (!fs.existsSync(file)) return { sensor: 'pricing', status: 'missing' };
  const src = fs.readFileSync(file, 'utf8');
  const prices = [];
  const re = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\{[^}]*?(?:price|monthly|yearly|amount)[^}]*?\}/gs;
  let m;
  while ((m = re.exec(src)) && prices.length < 200) {
    const block = m[0];
    const nums = [...block.matchAll(/(?:price|monthly|yearly|amount)[A-Za-z_]*['"]?\s*:\s*(\d+(?:\.\d+)?)/gi)]
      .map((x) => Number(x[1])).filter((n) => n > 0 && n < 100000);
    if (nums.length) prices.push({ name: m[1], values: nums.slice(0, 6) });
  }
  return {
    sensor: 'pricing', status: 'verified', measured_at: new Date().toISOString(),
    source: PRICING_SOURCE, bytes: src.length,
    extracted_price_points: prices.length, sample: prices.slice(0, 20),
  };
}

// ─── S8: billing live (Supabase PostgREST, service role — nunca loguea secretos)

function envValue(name) {
  try {
    const env = fs.readFileSync(path.join(SCAN_ROOT, '.env'), 'utf8');
    const m = env.match(new RegExp('^' + name + '=(.+)$', 'm'));
    if (m) return m[1].trim();
  } catch {}
  return process.env[name] || null;
}

async function supabaseGet(table, query, key) {
  const base = envValue('SUPABASE_URL');
  if (!base) return { ok: false, reason: 'no SUPABASE_URL' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(base.replace(/\/+$/, '') + '/rest/v1/' + table + '?' + query, {
      headers: { apikey: key, Authorization: 'Bearer ' + key, Prefer: 'count=exact' },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) return { ok: false, status: res.status };
    const cr = res.headers.get('content-range') || '';
    const m = cr.match(/\/(\d+)$/);
    return { ok: true, count: m ? Number(m[1]) : null, rows: await res.json().catch(() => null) };
  } catch (e) {
    clearTimeout(t);
    return { ok: false, reason: String(e.message || e).slice(0, 120) };
  }
}

async function sensorBilling() {
  const key = envValue('SUPABASE_SERVICE_ROLE_KEY') || envValue('SUPABASE_ANON_KEY');
  if (!key) return { sensor: 'billing-live', status: 'unavailable', reason: 'sin SUPABASE_*_KEY en .env' };
  const out = { sensor: 'billing-live', status: 'verified', measured_at: new Date().toISOString(), tables: {} };

  for (const tb of SUPABASE_TABLES) {
    const r = await supabaseGet(tb, 'select=*&limit=0', key);
    out.tables[tb] = r.ok ? { rows: r.count } : { error: r.status || r.reason };
  }

  const led = await supabaseGet(BILLING_LEDGER_TABLE,
    'select=status,is_recurring,is_refunded,billing_cycle,amount_usd&limit=10000', key);
  if (led.ok && Array.isArray(led.rows)) {
    let mrr = 0, oneTime = 0, recurringRows = 0;
    for (const r of led.rows) {
      const amt = Number(r.amount_usd) || 0;
      const active = ['paid', 'approved', 'active'].includes(r.status) && !r.is_refunded;
      if (!active) continue;
      if (r.is_recurring) {
        recurringRows++;
        if (r.billing_cycle === 'monthly') mrr += amt;
        else if (r.billing_cycle === 'quarterly') mrr += amt / 3;
        else if (r.billing_cycle === 'annual') mrr += amt / 12;
        else mrr += amt;
      } else {
        oneTime += amt;
      }
    }
    out.mrr_usd = Math.round(mrr * 100) / 100;
    out.arr_usd = Math.round(mrr * 12 * 100) / 100;
    out.one_time_revenue_usd = Math.round(oneTime * 100) / 100;
    out.recurring_rows_active = recurringRows;
  } else {
    out.ledger_error = led.status || led.reason;
    out.status = 'degraded';
  }
  return out;
}

// ─── S9: deploy-live — probes HTTP a las URLs de producción configuradas ──────

const DEPLOY_ENV_VARS = [
  'RAILWAY_BACKEND_URL', 'RAILWAY_FRONTEND_URL', 'RAILWAY_RUST_SIDECAR_URL',
  'NEXT_PUBLIC_API_URL', 'FRONTEND_URL',
];

async function probeUrl(url) {
  for (const path of ['/health', '/live', '/']) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(url.replace(/\/+$/, '') + path, { signal: ctrl.signal, redirect: 'manual' });
      clearTimeout(t);
      return { ok: res.status < 500, http_status: res.status, path };
    } catch { /* probar siguiente path */ }
  }
  return { ok: false, http_status: null, path: null };
}

async function sensorDeployLive() {
  const targets = [];
  const seen = new Set();
  for (const name of DEPLOY_ENV_VARS) {
    const url = envValue(name);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    targets.push({ env: name, url });
  }
  if (targets.length === 0) {
    return { sensor: 'deploy-live', status: 'unavailable', reason: 'sin URLs de deploy en .env (RAILWAY_*/FRONTEND_URL)' };
  }
  const results = [];
  await Promise.all(targets.map(async (t) => {
    const r = await probeUrl(t.url);
    results.push({
      env: t.env, host: new URL(t.url).host,
      status: r.ok ? 'up' : 'down', http_status: r.http_status, probe: r.path,
    });
  }));
  results.sort((a, b) => a.env.localeCompare(b.env));
  const up = results.filter((r) => r.status === 'up').length;
  return {
    sensor: 'deploy-live', status: up > 0 ? 'verified' : 'degraded',
    measured_at: new Date().toISOString(), targets: results,
  };
}

// ─── S10: market-data — research service del prediction sidecar (:8087) ──────

const DEFAULT_MARKET_QUERIES = [
  'SaaS dev-tools pricing LatAm market size 2026',
  'AI coding assistant market B2B SaaS benchmarks ARR multiple',
];

async function sensorMarketData() {
  const base = CFG.research_url || 'http://127.0.0.1:8087';
  const queries = Array.isArray(CFG.market_queries) && CFG.market_queries.length
    ? CFG.market_queries.slice(0, 4)
    : DEFAULT_MARKET_QUERIES;
  const key = envValue('SIDECAR_API_KEY');
  const out = { sensor: 'market-data', status: 'verified', measured_at: new Date().toISOString(), queries: [] };

  for (const q of queries) {
    const entry = { query: q };
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 45000);
      const res = await signedFetch(base.replace(/\/+$/, '') + '/api/v1/predictions/research/query', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(key ? { 'x-sidecar-key': key } : {}),
        },
        body: JSON.stringify({ query: q, mode: 'fast', interpret: false, learn: false, sources: 'auto', depth: 'fast' }),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) {
        entry.status = `http_${res.status}`;
      } else {
        const body = await res.json().catch(() => null);
        entry.status = 'ok';
        entry.sources_retrieved = body?.sources_retrieved ?? body?.sources?.length ?? null;
        entry.providers = Array.isArray(body?.provider_matrix) ? body.provider_matrix.length : null;
        entry.findings = Array.isArray(body?.findings) ? body.findings.length : null;
      }
    } catch (e) {
      entry.status = 'error';
      entry.reason = String(e.message || e).slice(0, 120);
    }
    out.queries.push(entry);
  }
  const ok = out.queries.filter((q) => q.status === 'ok');
  if (ok.length === 0) {
    out.status = 'degraded';
    out.reason = 'research service no respondió en ' + base;
  }
  out.sources_retrieved_total = ok.reduce((a, q) => a + (q.sources_retrieved || 0), 0);
  return out;
}

// ─── S11: ip-novelty — reporte de rust-patent-forge (.patent-forge/) ─────────

function sensorPatentForge() {
  const reportPath = CFG.patent_report
    ? path.resolve(SCAN_ROOT, CFG.patent_report)
    : path.join(SCAN_ROOT, '.patent-forge', 'patent-report.json');
  if (!fs.existsSync(reportPath)) {
    return { sensor: 'ip-novelty', status: 'unavailable', reason: 'sin .patent-forge/patent-report.json (correr: patent-forge scan <repo>)' };
  }
  try {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    const pa = report.prior_art || {};
    const stat = fs.statSync(reportPath);
    return {
      sensor: 'ip-novelty', status: 'verified',
      measured_at: report.generated_at || stat.mtime.toISOString(),
      report_path: path.relative(SCAN_ROOT, reportPath),
      files_ingested: report.files_ingested ?? null,
      invariants_extracted: report.invariants_extracted ?? null,
      novelty_delta: pa.novelty_delta ?? null,
      semantic_novelty_delta: pa.semantic_novelty_delta ?? null,
      fto_risk: pa.fto_risk ?? null,
      top_matches: Array.isArray(pa.top_matches) ? pa.top_matches.length : null,
      age_days: Math.round((Date.now() - stat.mtimeMs) / 86400000),
    };
  } catch (e) {
    return { sensor: 'ip-novelty', status: 'degraded', reason: String(e.message || e).slice(0, 200) };
  }
}

// ─── S12: census — inventario total de superficie funcional ─────────────────
// Cuenta TODO lo contable del repo: páginas/dashboards/componentes/hooks del
// frontend, endpoints/tablas del backend, agentes/datos/IP/tests/deps/docs.
// Determinista (filesystem + regex), status verified — cada número es un
// conteo real sobre disco, no una estimación.

function censusWalk(dir, exts = null) {
  const out = [];
  const rec = (d) => {
    if (!fs.existsSync(d)) return;
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) rec(p);
      } else if (!exts || exts.has(path.extname(e.name).toLowerCase())) {
        out.push(p);
      }
    }
  };
  rec(dir);
  return out;
}

const CODE_TS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const CODE_RS = new Set(['.rs']);

function countRegexFiles(files, re) {
  let n = 0;
  for (const f of files) {
    try {
      const src = fs.readFileSync(f, 'utf8');
      const m = src.match(re);
      if (m) n += m.length;
    } catch { /* skip */ }
  }
  return n;
}

function countLinesIn(files) {
  let n = 0;
  for (const f of files) n += countLines(f);
  return n;
}

function dirSizeAndFiles(dir) {
  let bytes = 0, files = 0;
  for (const f of censusWalk(dir)) {
    files++;
    try { bytes += fs.statSync(f).size; } catch { /* skip */ }
  }
  return { files, bytes };
}

function sensorCensus() {
  const root = SCAN_ROOT;
  const c = {};
  const rel = (p) => path.relative(root, p).replace(/\\/g, '/');

  // ── FRONTEND (Next.js App Router) ──
  const appDir = path.join(root, 'landing-next', 'src', 'app');
  const allPages = censusWalk(appDir, CODE_TS).filter((f) => /page\.tsx?$/.test(path.basename(f)));
  const under = (files, seg) => files.filter((f) => rel(f).includes(`/${seg}/`));
  c.frontend = {
    pages_total: allPages.length,
    pages_dashboard: under(allPages, 'dashboard').length,
    pages_admin: under(allPages, 'admin').length,
    pages_ide: under(allPages, 'ide').length,
    pages_public: allPages.length - under(allPages, 'dashboard').length
      - under(allPages, 'admin').length - under(allPages, 'ide').length,
    dashboard_verticals: (() => {
      const d = path.join(appDir, 'dashboard');
      try {
        return fs.readdirSync(d, { withFileTypes: true })
          .filter((e) => e.isDirectory()).length;
      } catch { return 0; }
    })(),
    components_tsx: censusWalk(path.join(root, 'landing-next', 'src', 'components'), CODE_TS).length,
    components_stories: censusWalk(path.join(root, 'landing-next', 'src'), CODE_TS)
      .filter((f) => /\.stories\.tsx?$/.test(f)).length,
    hooks: censusWalk(path.join(root, 'landing-next', 'src'), CODE_TS)
      .filter((f) => /use[A-Z][A-Za-z]*\.tsx?$/.test(path.basename(f))).length,
  };
  // LOC por capa frontend
  for (const [key, dir] of [['app', 'app'], ['components', 'components'], ['lib', 'lib'], ['hooks', 'hooks']]) {
    const files = censusWalk(path.join(root, 'landing-next', 'src', dir), CODE_TS);
    c.frontend[`loc_${key}`] = countLinesIn(files);
  }

  // ── BACKEND (Express + sidecars) ──
  const routeFiles = censusWalk(path.join(root, 'server', 'routes'), CODE_TS);
  const serviceFiles = censusWalk(path.join(root, 'server', 'services'), CODE_TS);
  const middlewareFiles = censusWalk(path.join(root, 'server', 'middleware'), CODE_TS);
  const endpointRe = /\b(?:router|app)\.(get|post|put|delete|patch|options|head)\s*\(/g;
  c.backend = {
    route_files: routeFiles.length,
    service_files: serviceFiles.length,
    middleware_files: middlewareFiles.length,
    express_endpoints: countRegexFiles(routeFiles, endpointRe)
      + countRegexFiles(censusWalk(path.join(root, 'server'), CODE_TS)
          .filter((f) => /^(index|loader|app)\.tsx?$/.test(path.basename(f))), endpointRe),
  };
  // sidecar endpoints: .route("/path", web::get()...) en Rust actix
  const rustFiles = [];
  const rustDirs = ['rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
    'rust-media-sidecar', 'rust-prediction-sidecar', 'rust-game-dev-sidecar',
    'rust-dev-core-gateway', 'rust-llm-sidecar', 'rust-shared-modules',
    'rust-intelligent-cache', 'rust-patent-forge', 'rust-device-agent'];
  for (const rd of rustDirs) {
    for (const f of censusWalk(path.join(root, rd, 'src'), CODE_RS)) rustFiles.push(f);
  }
  c.backend.rust_source_files = rustFiles.length;
  c.backend.rust_route_defs = countRegexFiles(rustFiles, /\.route\s*\(\s*"/g);
  // LOC backend por capa
  const serverRel = (f) => path.relative(path.join(root, 'server'), f).replace(/\\/g, '/');
  const EXCLUDED_LAYERS = new Set(['routes/', 'services/', 'middleware/']);
  for (const [key, dir] of [['routes', 'routes'], ['services', 'services'], ['middleware', 'middleware'], ['root', '.']]) {
    const base = dir === '.' ? path.join(root, 'server') : path.join(root, 'server', dir);
    const files = censusWalk(base, CODE_TS)
      .filter((f) => dir !== '.' || ![...EXCLUDED_LAYERS].some((p) => serverRel(f).startsWith(p)));
    c.backend[`loc_${key}`] = countLinesIn(files);
  }

  // ── DATA / DB ──
  const migrations = censusWalk(path.join(root, 'supabase', 'migrations'), new Set(['.sql']));
  let createTables = 0;
  for (const f of migrations) {
    try {
      const m = fs.readFileSync(f, 'utf8').match(/create\s+table\s+(if\s+not\s+exists\s+)?/gi);
      if (m) createTables += m.length;
    } catch { /* skip */ }
  }
  const canon = dirSizeAndFiles(path.join(root, '.agents', 'training', 'canonical'));
  c.data = {
    migrations: migrations.length,
    tables_created: createTables,
    canonical_files: canon.files,
    canonical_mb: Math.round(canon.bytes / 1048576),
    battery_domains: (() => {
      try {
        return fs.readdirSync(path.join(root, '.agents', 'training', 'canonical', 'self_generated'))
          .filter((f) => f.endsWith('.jsonl')).length;
      } catch { return 0; }
    })(),
  };

  // ── AGENTS / AI ──
  const subagentFiles = censusWalk(path.join(root, 'rust-autonomous-sidecar', 'src', 'subagents'), CODE_RS);
  const skillsDir = path.join(root, '.agents', 'skills');
  let skillCount = 0;
  try {
    skillCount = fs.readdirSync(skillsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory()).length;
  } catch { /* skip */ }
  c.agents = {
    subagent_modules: subagentFiles.length,
    agent_contract_file: fs.existsSync(path.join(root, 'rust-autonomous-sidecar', 'src', 'agent_contracts.rs')),
    skills: skillCount,
    sidecars: SERVICES.length,
  };

  // ── IP ──
  const ipDocs = censusWalk(path.join(root, 'docs'), new Set(['.md']))
    .filter((f) => /IP_|PATENT|PATENTE/i.test(path.basename(f)));
  const registryV4 = path.join(root, 'docs', 'IP_REGISTRY_V4.md');
  let ipEntries = null;
  if (fs.existsSync(registryV4)) {
    const src = fs.readFileSync(registryV4, 'utf8');
    ipEntries = new Set(src.match(/IP-V4-\d{3}/g) || []).size;
  }
  c.ip = { registry_docs: ipDocs.length, registry_v4_ids: ipEntries };

  // ── TESTS / DEPS / DOCS / OPS ──
  c.tests = { files: repo_test_count(c) };
  c.deps = {};
  for (const pj of ['package.json', 'landing-next/package.json', 'server/package.json']) {
    const p = path.join(root, pj);
    if (!fs.existsSync(p)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      c.deps[pj] = {
        deps: Object.keys(j.dependencies || {}).length,
        devDeps: Object.keys(j.devDependencies || {}).length,
      };
    } catch { /* skip */ }
  }
  const cargoToml = path.join(root, 'Cargo.toml');
  if (fs.existsSync(cargoToml)) {
    const src = fs.readFileSync(cargoToml, 'utf8');
    const members = src.match(/members\s*=\s*\[([\s\S]*?)\]/);
    c.deps['cargo_workspace_members'] = members
      ? (members[1].match(/"[^"]+"/g) || []).length : null;
  }
  c.docs = {
    md_files: censusWalk(path.join(root, 'docs'), new Set(['.md'])).length,
    workflows: censusWalk(path.join(root, '.github', 'workflows')).length,
  };
  c.ops = {
    scripts: censusWalk(path.join(root, 'scripts'), CODE_TS).length
      + censusWalk(path.join(root, 'scripts'), new Set(['.mjs', '.cjs', '.py', '.sh', '.ps1'])).length,
  };
  // markers de deuda inline
  const markerFiles = [
    ...censusWalk(path.join(root, 'server'), CODE_TS),
    ...censusWalk(path.join(root, 'landing-next', 'src'), CODE_TS),
    ...rustFiles,
  ];
  c.markers = {
    todo_fixme_hack: countRegexFiles(markerFiles, /\b(TODO|FIXME|HACK|XXX)\b/g),
  };

  return { sensor: 'census', status: 'verified', measured_at: new Date().toISOString(), census: c };
}

// test file count reutiliza la misma heurística de S1 (TEST_DIRS)
function repo_test_count() {
  let n = 0;
  for (const d of TEST_DIRS) {
    for (const f of walk(path.join(SCAN_ROOT, d))) {
      const b = path.basename(f);
      if (/\.(test|spec)\.[tj]sx?$/.test(b) || /_test\.rs$|\.test\.rs$|tests?\//.test(f)) n++;
    }
  }
  return n;
}

// ─── Orquestador de wedges ──────────────────────────────────────────────────
// Convierte los wedges declarados en config en hipótesis auditadas: adjunta
// evidencia medida (pricing extraído, filas billing, deploy, market, IP) y
// detecta inconsistencias (p.ej. wedge "live" con ARR medido $0). Además
// auto-propone wedges desde CFG.wedge_rules cuando las señales del repo los
// soportan. Todo lo auto-propuesto nace status 'candidate' y sus ARR son
// escenarios claimed-modeled — nunca se presentan como medidos.

function normWedgeText(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function wedgeTokens(name) {
  return normWedgeText(name).split(' ').filter((t) => t.length > 2);
}

function collectWedgeEvidence(w, ctx) {
  const toks = wedgeTokens(w.name || w);
  const priceNames = ctx.priceNames || [];
  const billingRows = ctx.billingRows || {};
  const pricing_matches = priceNames.filter((n) => toks.some((t) => n.includes(t)));
  const billing_tables = Object.entries(billingRows)
    .filter(([tb]) => toks.some((t) => normWedgeText(tb).includes(t) || t.includes(normWedgeText(tb))))
    .map(([table, rows]) => ({ table, rows }));
  return {
    pricing_matches: pricing_matches.length,
    pricing_match_names: pricing_matches.slice(0, 5),
    billing_tables,
    billing_rows_total: billing_tables.reduce((a, b) => a + (b.rows || 0), 0),
    market_sources: ctx.marketSources,
    ip_novelty_delta: ctx.ipNovelty,
    runtime_services_up: ctx.runtimeUp,
    deploy_targets_up: ctx.deployUp,
  };
}

function auditWedgeStatus(w, evidence, ctx) {
  const warnings = [];
  let suggested = w.status || 'candidate';
  if (w.status === 'live' && ctx.arrMeasured === 0) {
    warnings.push('status_live_sin_ingresos_medidos');
  }
  if (w.status === 'candidate' && (evidence.billing_rows_total > 0 || evidence.pricing_matches > 0)) {
    suggested = 'live';
    warnings.push('evidencia_sugiere_live');
  }
  if (w.status === 'blocked') warnings.push('bloqueado_manual');
  return { declared: w.status || 'candidate', suggested, warnings };
}

function arrFromTemplate(tpl) {
  // tpl: { monthly_price, customers, adoption:[f1,f2,f3] } → arr_yN mid estimado.
  // low/high = ±40%/±80% del mid (escenario, no forecast).
  if (!tpl || typeof tpl.monthly_price !== 'number') return null;
  const customers = tpl.customers ?? 100;
  const adoption = Array.isArray(tpl.adoption) && tpl.adoption.length === 3 ? tpl.adoption : [0.2, 0.6, 1.0];
  const out = {};
  for (let y = 1; y <= 3; y++) {
    const mid = Math.round(tpl.monthly_price * customers * adoption[y - 1] * 12);
    out[`arr_y${y}`] = { low: Math.round(mid * 0.4), mid, high: Math.round(mid * 1.8) };
  }
  return out;
}

function orchestrateWedges(ctx) {
  const priceNames = (ctx.pricing?.sample || []).map((p) => normWedgeText(p.name));
  const billingRows = {};
  for (const [tb, v] of Object.entries(ctx.billing?.tables || {})) {
    billingRows[tb] = v && typeof v.rows === 'number' ? v.rows : null;
  }
  const full = {
    ...ctx,
    priceNames,
    billingRows,
    marketSources: ctx.market?.status === 'verified' ? (ctx.market.sources_retrieved_total ?? null) : null,
    ipNovelty: typeof ctx.ip?.novelty_delta === 'number' ? ctx.ip.novelty_delta : null,
    runtimeUp: (ctx.runtime?.services || []).filter((s) => s.status === 'up').length,
    deployUp: ctx.deploy?.status === 'verified' || ctx.deploy?.status === 'degraded'
      ? (ctx.deploy.targets || []).filter((t) => t.status === 'up').length
      : null,
    arrMeasured: ctx.billing?.status === 'verified' ? (ctx.billing.arr_usd ?? 0) : null,
  };

  const out = [];
  for (const w of WEDGES) {
    const evidence = collectWedgeEvidence(w, full);
    out.push({
      ...w,
      origin: 'config',
      evidence,
      status_audit: auditWedgeStatus(w, evidence, full),
    });
  }

  // Auto-propuestas: CFG.wedge_rules = [{ name, status?, arr_y1..y3 | arr_template, note, match? }]
  // Se descartan si el nombre solapa ≥50% tokens con un wedge existente
  // (evita doble-conteo de DCF por el mismo negocio con otro nombre).
  const existingTokens = out.map((w) => new Set(wedgeTokens(w.name)));
  for (const r of Array.isArray(CFG.wedge_rules) ? CFG.wedge_rules : []) {
    if (!r || !r.name) continue;
    if (out.some((w) => w.name === r.name)) continue;
    const rtoks = wedgeTokens(r.name);
    const dup = existingTokens.some((set) => {
      const shared = rtoks.filter((t) => set.has(t)).length;
      return rtoks.length > 0 && shared / rtoks.length >= 0.5;
    });
    if (dup) continue;
    const arr = {};
    for (const y of [1, 2, 3]) {
      arr[`arr_y${y}`] = r[`arr_y${y}`] || arrFromTemplate(r.arr_template)?.[`arr_y${y}`] || { low: 0, mid: 0, high: 0 };
    }
    const evidence = collectWedgeEvidence({ name: r.name }, full);
    out.push({
      name: r.name,
      status: r.status || 'candidate',
      arr_y1: arr.arr_y1, arr_y2: arr.arr_y2, arr_y3: arr.arr_y3,
      note: r.note || 'auto-propuesto por wedge_rules (escenario claimed-modeled)',
      origin: 'auto',
      rule_match: r.match || null,
      evidence,
      status_audit: auditWedgeStatus({ name: r.name, status: r.status || 'candidate' }, evidence, full),
    });
  }
  return out;
}

function wedgeOrchestrationSummary(wedgesOrq) {
  const byOrigin = {}, byStatus = {}, warnings = [];
  for (const w of wedgesOrq) {
    byOrigin[w.origin || 'config'] = (byOrigin[w.origin || 'config'] || 0) + 1;
    byStatus[w.status] = (byStatus[w.status] || 0) + 1;
    if (w.status_audit?.warnings?.length) warnings.push({ name: w.name, warnings: w.status_audit.warnings });
  }
  return {
    total: wedgesOrq.length,
    by_origin: byOrigin,
    by_status: byStatus,
    with_billing_evidence: wedgesOrq.filter((w) => (w.evidence?.billing_rows_total ?? 0) > 0).length,
    with_pricing_evidence: wedgesOrq.filter((w) => (w.evidence?.pricing_matches ?? 0) > 0).length,
    status_warnings: warnings,
  };
}

// ─── Capa canónica: métricas + valuación ─────────────────────────────────────

function censusMetrics(censusRes) {
  const c = censusRes?.census;
  if (!c) return [];
  const out = [];
  const push = (name, value, unit = 'count') => {
    if (value === null || value === undefined) return;
    out.push(metric(`census.${name}`, value, unit, 'verified', 'ground-truth S12 census'));
  };
  for (const [k, v] of Object.entries(c.frontend || {})) push(`frontend.${k}`, v);
  for (const [k, v] of Object.entries(c.backend || {})) push(`backend.${k}`, v);
  for (const [k, v] of Object.entries(c.data || {})) push(`data.${k}`, v, k === 'canonical_mb' ? 'mb' : 'count');
  for (const [k, v] of Object.entries(c.agents || {})) push(`agents.${k}`, v);
  for (const [k, v] of Object.entries(c.ip || {})) push(`ip.${k}`, v);
  for (const [k, v] of Object.entries(c.tests || {})) push(`tests.${k}`, v);
  for (const [k, v] of Object.entries(c.deps || {})) {
    if (typeof v === 'number') push(`deps.${k}`, v);
    else for (const [k2, v2] of Object.entries(v)) push(`deps.${k}.${k2}`, v2);
  }
  for (const [k, v] of Object.entries(c.docs || {})) push(`docs.${k}`, v);
  for (const [k, v] of Object.entries(c.ops || {})) push(`ops.${k}`, v);
  for (const [k, v] of Object.entries(c.markers || {})) push(`markers.${k}`, v);
  return out;
}

function metric(name, value, unit, status, source, extra = {}) {
  return { name, value, unit, status, source, measured_at: new Date().toISOString(), ...extra };
}

function buildCanonical(repo, engine, reports, runtime, pricing, billing, deploy, market, ip) {
  const metrics = [];
  const g = (p) => (engine?.data ? p(engine.data) : undefined);

  // --- verified: disco ---
  metrics.push(metric('repo.total_lines', repo.total_lines, 'sloc', 'verified', 'ground-truth S1'));
  metrics.push(metric('repo.total_files', repo.total_files, 'files', 'verified', 'ground-truth S1'));
  metrics.push(metric('repo.test_files', repo.test_files, 'files', 'verified', 'ground-truth S1'));
  for (const [area, d] of Object.entries(repo.areas)) {
    metrics.push(metric(`repo.area.${area}.lines`, d.lines, 'sloc', 'verified', 'ground-truth S1', { files: d.files }));
  }

  // --- verified: engine TS (si corrió) ---
  const engSloc = g((d) => d?.slocTotal ?? d?.analysis?.totalSloc ?? d?.sloc ?? d?.metrics?.totalSloc);
  if (typeof engSloc === 'number') {
    metrics.push(metric('engine.sloc_total', engSloc, 'sloc', 'verified', 'valuation-engine analyze (incluye JSON/MD)'));
    const engCode = g((d) => { const l = d?.slocPorLenguaje || {}; return Object.entries(l).filter(([k]) => !['JSON','Markdown','YAML'].includes(k)).reduce((a, [,v]) => a + v, 0); });
    if (typeof engCode === 'number') metrics.push(metric('engine.sloc_code_only', engCode, 'sloc', 'verified', 'valuation-engine analyze'));
  }

  // --- verified: wiring report ---
  const w = reports.wiring;
  if (w.status === 'verified' && w.data !== undefined) {
    metrics.push(metric('wiring.express_routes', w.express_routes ?? w.summary?.express_routes ?? null, 'routes', 'verified', w.file));
  }
  const wData = latestReport('wiring-audit-')?.data;
  if (wData) {
    const s = wData.summary || wData.totals || {};
    for (const [k, v] of Object.entries(s)) {
      if (typeof v === 'number') metrics.push(metric(`wiring.${k}`, v, 'count', 'verified', w.file));
    }
  }

  // --- verified: runtime ---
  const up = runtime.services.filter((s) => s.status === 'up');
  metrics.push(metric('runtime.services_up', up.length, 'services', 'verified', 'GET /health ×8'));
  metrics.push(metric('runtime.services_total', runtime.services.length, 'services', 'verified', 'config'));
  metrics.push(metric('runtime.subagents_live', up.find((s) => s.service === 'rust-autonomous-sidecar')?.subagents_count ?? null, 'agents', 'verified', ':8084/health'));

  // --- billing live: ARR/MRR medido o claimed explícito ---
  const billingOk = billing && billing.status === 'verified' && typeof billing.arr_usd === 'number';
  if (billingOk) {
    for (const [tb, v] of Object.entries(billing.tables || {})) {
      if (v && typeof v.rows === 'number') {
        metrics.push(metric('billing.' + tb, v.rows, 'rows', 'verified', 'Supabase PostgREST count'));
      }
    }
    metrics.push(metric('business.mrr_usd', billing.mrr_usd, 'usd', 'verified', 'billing_ledger MRR'));
    metrics.push(metric('business.arr_usd', billing.arr_usd, 'usd', 'verified', 'billing_ledger ARR'));
    metrics.push(metric('business.one_time_revenue_usd', billing.one_time_revenue_usd, 'usd', 'verified', 'billing_ledger'));
    if (typeof billing.recurring_rows_active === 'number') {
      metrics.push(metric('billing.recurring_active_rows', billing.recurring_rows_active, 'rows', 'verified', 'billing_ledger'));
    }
  } else {
    metrics.push(metric('business.arr_usd', null, 'usd', 'claimed',
      'billing no disponible — ' + (billing?.reason || billing?.ledger_error || billing?.status || 'sin datos')));
  }

  // --- claimed: cosas dichas en docs sin medición ---
  const claimed = [
    ['ip.patent_pending_filings', null, 'filings', 'claimed', 'IP_REGISTRY_INDEX.md — sin número de solicitud verificado'],
    ['token.bye.users', 0, 'users', 'verified', 'docs/BYE_TOKENOMICS_PREDICTION — autodeclarado 0'],
    ['deploy.sidecars_in_railway', 0, 'services', 'claimed', 'deploy workflows: solo rust-sidecar manual'],
    ['llm.production_gpu', 0, 'gpus', 'verified', 'Ollama local CPU — sin GPU en prod'],
  ];
  for (const [name, value, unit, status, source] of claimed) {
    metrics.push(metric(name, value, unit, status, source));
  }

  // --- verified: deploy-live (S9) ---
  if (deploy && (deploy.status === 'verified' || deploy.status === 'degraded')) {
    const targets = deploy.targets || [];
    metrics.push(metric('deploy.targets_up', targets.filter((t) => t.status === 'up').length, 'targets', 'verified', 'ground-truth S9 HTTP probes'));
    metrics.push(metric('deploy.targets_total', targets.length, 'targets', 'verified', 'ground-truth S9 config .env'));
  }

  // --- verified: market-data (S10) ---
  if (market && market.status === 'verified') {
    const okQueries = (market.queries || []).filter((q) => q.status === 'ok');
    metrics.push(metric('market.research_sources', market.sources_retrieved_total ?? 0, 'sources', 'verified', 'prediction-sidecar :8087 research'));
    metrics.push(metric('market.research_queries_ok', okQueries.length, 'queries', 'verified', 'ground-truth S10'));
  }

  // --- verified: ip-novelty (S11) ---
  if (ip && ip.status === 'verified') {
    const src = ip.report_path || 'patent-forge report';
    if (typeof ip.novelty_delta === 'number') metrics.push(metric('ip.novelty_delta', ip.novelty_delta, 'score', 'verified', src));
    if (typeof ip.semantic_novelty_delta === 'number') metrics.push(metric('ip.semantic_novelty_delta', ip.semantic_novelty_delta, 'score', 'verified', src));
    if (typeof ip.fto_risk === 'number') metrics.push(metric('ip.fto_risk', ip.fto_risk, 'score', 'verified', src));
    if (typeof ip.invariants_extracted === 'number') metrics.push(metric('ip.invariants_extracted', ip.invariants_extracted, 'invariants', 'verified', src));
  }

  return metrics;
}

// ─── Valuación (fórmulas transparentes) ─────────────────────────────────────

function valuate(metrics, repo, reports, runtime, wedgesOverride) {
  const totalLoc = repo.total_lines;
  // descuento por código muerto: % de ítems Rust huérfanos del último wiring audit
  const wData = latestReport('wiring-audit-')?.data;
  const orphanPct = (() => {
    const ro = wData?.rust_orphans;
    if (ro && typeof ro === 'object') {
      let total = 0, orphans = 0;
      for (const sc of Object.values(ro)) {
        if (sc && typeof sc.total_public_items === 'number') {
          total += sc.total_public_items;
          orphans += Array.isArray(sc.orphans) ? sc.orphans.length : 0;
        }
      }
      if (total > 0) return Math.min(orphans / total, 0.95);
    }
    const sm = wData?.summary || wData?.totals || {};
    const t = sm.rust_items_total ?? sm.rust_public_items ?? null;
    const o = sm.rust_orphans_count ?? sm.rust_items_orphaned ?? null;
    if (typeof t === 'number' && typeof o === 'number' && t > 0) return Math.min(o / t, 0.95);
    return null;
  })();
  const wiredLoc = orphanPct != null ? Math.round(totalLoc * (1 - orphanPct * VAL_PARAMS.orphanWiredFactor)) : totalLoc;
  // (los huérfanos Rust son ~una fracción del total; aplicamos un factor del ratio como proxy conservador)

  const REPL_LOW = VAL_PARAMS.repl.low, REPL_MID = VAL_PARAMS.repl.mid, REPL_HIGH = VAL_PARAMS.repl.high;
  const replication = {
    gross_loc: totalLoc, wired_loc_estimate: wiredLoc,
    orphan_ratio_rust: orphanPct,
    low_usd: Math.round(wiredLoc * REPL_LOW),
    mid_usd: Math.round(wiredLoc * REPL_MID),
    high_usd: Math.round(wiredLoc * REPL_HIGH),
    basis: 'LOC wired × USD/LOC (rango industria para desarrollo asistido por IA)',
  };

  // --- escenarios de negocio: ARR año 1-N por wedge, DCF simplificado ---
  // Los wedges vienen del orquestador (config + auto-propuestas con evidencia).
  // Son escenarios claimed-modeled, no forecasts medidos.
  const wedges = Array.isArray(wedgesOverride) && wedgesOverride.length ? wedgesOverride : WEDGES;

  const { discount: DISC, margin: MARGIN, years: YEARS } = VAL_PARAMS.dcf;
  function dcfRange(arr) {
    const calc = (k) => {
      let pv = 0;
      for (let t = 1; t <= YEARS; t++) pv += ((arr[`arr_y${t}`]?.[k] ?? 0) * MARGIN) / Math.pow(1 + DISC, t);
      return Math.round(pv);
    };
    return { low: calc('low'), mid: calc('mid'), high: calc('high') };
  }

  const business = wedges.map((w) => ({ ...w, dcf_usd: dcfRange(w) }));
  const businessTotal = business.reduce((acc, w) => ({
    low: acc.low + w.dcf_usd.low, mid: acc.mid + w.dcf_usd.mid, high: acc.high + w.dcf_usd.high,
  }), { low: 0, mid: 0, high: 0 });

  // --- rango final: piso = replicación, upside = replicación + negocio ---
  const arrMetric = metrics.find((x) => x.name === 'business.arr_usd');
  const arrMeasured = arrMetric && arrMetric.status === 'verified' ? arrMetric.value : null;
  const valuation = {
    replication_cost_usd: replication,
    business_dcf_usd: { ...businessTotal, wedges: business },
    headline: {
      floor_usd: replication.mid_usd,                       // lo que costaría rehacer el código wired
      current_realizable_usd: businessTotal.mid,            // valor de los escenarios DCF
      arr_measured_usd: arrMeasured,                        // null = no medido; 0 = medido en cero
      arr_measured_label: arrMeasured == null ? 'no medido' : (arrMeasured === 0 ? 'medido: $0' : 'medido'),
      scenario_seed_usd: { low: replication.mid_usd, mid: replication.mid_usd + businessTotal.mid, high: replication.high_usd + businessTotal.high },
      note: 'floor = costo de replicación del código verificado. scenario_seed = piso + DCF de wedges si se ejecuta GTM. ARR sale de billing_ledger si el sensor respondió; si no, queda claimed.',
    },
    confidence: {
      code_metrics: 0.9, wiring: wData ? 0.8 : 0.4, runtime: 0.95,
      business: arrMeasured != null ? 0.5 : 0.3,   // medido > escenario
      overall: 0.55,
    },
  };

  return { metrics, valuation, wedges_status: business.map((w) => ({ name: w.name, status: w.status })) };
}

// ─── reporte markdown ────────────────────────────────────────────────────────

function renderMd(snapshot) {
  const v = snapshot.valuation;
  const r = v.replication_cost_usd;
  const b = v.business_dcf_usd;
  const arr = v.headline.arr_measured_usd;
  const arrTxt = arr == null
    ? 'no medido (billing no disponible)'
    : '$' + arr.toLocaleString('en-US') + (arr === 0 ? ' — medido en cero' : '');
  const L = [];
  L.push(`# VALUATION_CURRENT — generado por ground-truth engine`);
  L.push(`> ${snapshot.measured_at} · git \`${snapshot.git_sha}\` · corrida \`${snapshot.run_id}\``);
  L.push(`> **Regla**: solo métricas \`verified\` entran a las fórmulas. Todo lo demás está etiquetado.`);
  L.push('');
  L.push(`## Headline`);
  L.push(`| Métrica | USD |`);
  L.push(`|---|---|`);
  L.push(`| Piso (costo de replicación, LOC wired) | **$${r.mid_usd.toLocaleString('en-US')}** (rango $${r.low_usd.toLocaleString('en-US')}–$${r.high_usd.toLocaleString('en-US')}) |`);
  L.push(`| Valor realizable hoy (DCF wedges) | **$${b.mid.toLocaleString('en-US')}** (rango $${b.low.toLocaleString('en-US')}–$${b.high.toLocaleString('en-US')}) |`);
  L.push(`| Escenario seed (piso + negocio si hay GTM) | **$${v.headline.scenario_seed_usd.mid.toLocaleString('en-US')}** |`);
  L.push(`| ARR real medido | **${arrTxt}** |`);
  L.push('');
  L.push(`## Repo (verified, disco)`);
  L.push(`- **${snapshot.repo.total_lines.toLocaleString('en-US')} líneas** en ${snapshot.repo.total_files.toLocaleString('en-US')} archivos de código`);
  L.push(`- LOC por área: ${Object.entries(snapshot.repo.areas).map(([k, d]) => `${k}=${d.lines.toLocaleString('en-US')}`).join(' · ')}`);
  L.push(`- Archivos de test: ${snapshot.repo.test_files}`);
  const w = snapshot.reports.wiring;
  if (w.status === 'verified') L.push(`- Wiring: \`${w.file}\``);
  const rt = snapshot.runtime.services.filter((s) => s.status === 'up');
  L.push(`- Runtime: ${rt.length}/${snapshot.runtime.services.length} servicios UP (${rt.map((s) => s.service).join(', ')})`);
  if (snapshot.billing_summary && snapshot.billing_summary.status === 'verified') {
    L.push(`- Billing live: MRR $${(snapshot.billing_summary.mrr_usd ?? 0).toLocaleString('en-US')} · one-time $${(snapshot.billing_summary.one_time ?? 0).toLocaleString('en-US')}`);
  } else if (snapshot.billing_summary) {
    L.push(`- Billing live: ${snapshot.billing_summary.status} (${snapshot.billing_summary.reason || 'sin detalle'})`);
  }
  if (snapshot.census) {
    const c = snapshot.census;
    L.push('');
    L.push('## Censo de superficie (S12 — todo conteo verified)');
    L.push(`- **Frontend**: ${c.frontend?.pages_total ?? '?'} páginas (${c.frontend?.pages_dashboard ?? '?'} dashboard en ${c.frontend?.dashboard_verticals ?? '?'} verticales, ${c.frontend?.pages_admin ?? '?'} admin, ${c.frontend?.pages_ide ?? '?'} IDE) · ${c.frontend?.components_tsx ?? '?'} componentes · ${c.frontend?.hooks ?? '?'} hooks`);
    L.push(`- **Backend**: ${c.backend?.route_files ?? '?'} route files · ~${c.backend?.express_endpoints ?? '?'} endpoints Express · ${c.backend?.rust_route_defs ?? '?'} route defs Rust · ${c.backend?.service_files ?? '?'} services`);
    L.push(`- **Datos**: ${c.data?.migrations ?? '?'} migraciones · ~${c.data?.tables_created ?? '?'} CREATE TABLE · canonical battery ${c.data?.canonical_mb ?? '?'}MB / ${c.data?.canonical_files ?? '?'} archivos`);
    L.push(`- **Agentes**: ${c.agents?.subagent_modules ?? '?'} módulos subagentes · ${c.agents?.skills ?? '?'} skills · ${c.agents?.sidecars ?? '?'} sidecars`);
    L.push(`- **Tests/deps/docs**: ${c.tests?.files ?? '?'} test files · ${c.docs?.md_files ?? '?'} docs · ${c.ops?.scripts ?? '?'} scripts · ${c.markers?.todo_fixme_hack ?? '?'} markers TODO/FIXME`);
  }
  // Sensores nuevos (S13-S15)
  if (snapshot.debt_risk) {
    const d = snapshot.debt_risk;
    L.push('');
    L.push(`## Deuda Técnica y Riesgo (S13)`);
    L.push(`- **Score agregado**: ${d.aggregate_score ?? 'N/A'}/100 (severity: ${d.severity ?? 'N/A'})`);
    if (d.diana?.status === 'verified') {
      L.push(`- **DIANA score**: ${d.diana.score} — ${d.diana.breakdown?.critical ?? 0} critical, ${d.diana.breakdown?.high ?? 0} high, ${d.diana.breakdown?.medium ?? 0} medium`);
    } else {
      L.push(`- **DIANA score**: ${d.diana?.status ?? 'unavailable'} (${d.diana?.reason ?? 'sin detalle'})`);
    }
    if (d.debt_markers?.status === 'verified') {
      const m = d.debt_markers;
      L.push(`- **Debt markers**: ${m.total ?? 0} total (TODO: ${m.by_type?.TODO ?? 0}, FIXME: ${m.by_type?.FIXME ?? 0}, XXX: ${m.by_type?.XXX ?? 0}, HACK: ${m.by_type?.HACK ?? 0})`);
    }
    if (d.test_coverage?.status === 'verified') {
      L.push(`- **Test coverage**: ${(d.test_coverage.coverage_pct ?? 0).toFixed(1)}% — ${d.test_coverage.files_with_tests ?? 0}/${d.test_coverage.total_source_files ?? 0} archivos con tests`);
    }
    if (d.spof?.status === 'verified') {
      L.push(`- **SPOF risk**: ${d.spof.count ?? 0} single points of failure — críticos: ${d.spof.critical ?? 0}`);
    }
    if (d.bus_factor?.status === 'verified') {
      L.push(`- **Bus factor**: ${d.bus_factor.factor ?? 'N/A'} — contributors en top files: ${d.bus_factor.top_contributors ?? 'N/A'}`);
    }
    if (d.attack_surface?.status === 'verified') {
      L.push(`- **Attack surface**: ${d.attack_surface.score ?? 'N/A'}/100 — endpoints públicos: ${d.attack_surface.public_endpoints ?? 0}, external deps: ${d.attack_surface.external_deps ?? 0}`);
    }
  }

  if (snapshot.claims_audit) {
    const c = snapshot.claims_audit;
    L.push('');
    L.push(`## Auditoría de Claims (S14)`);
    L.push(`- **Total claims**: ${c.total_claims ?? 0} detectados en docs/`);
    L.push(`- **Verificados**: ${c.verified ?? 0} (con evidencia en <5min)`);
    L.push(`- **Claimed**: ${c.claimed ?? 0} (sin evidencia inmediata)`);
    L.push(`- **Superseded**: ${c.superseded ?? 0} (reemplazados por datos nuevos)`);
    L.push(`- **Blocked**: ${c.blocked ?? 0} (bloqueados por dependencias)`);
    L.push(`- **Por tipo**: revenue=${c.by_type?.revenue ?? 0}, patent=${c.by_type?.patent ?? 0}, accuracy=${c.by_type?.accuracy ?? 0}, uniqueness=${c.by_type?.uniqueness ?? 0}, future_feature=${c.by_type?.future_feature ?? 0}`);
    if (c.verified_claims && c.verified_claims.length > 0) {
      L.push(`- **Sample verified**: ${c.verified_claims.slice(0, 3).map((x) => `"${x.text}" (${x.file}:${x.line})`).join(', ')}`);
    }
  }

  if (snapshot.verticals_readiness) {
    const v = snapshot.verticals_readiness;
    L.push('');
    L.push(`## Readiness de Verticales (S15)`);
    L.push(`- **Total verticales**: ${v.total_verticals ?? 0} evaluados`);
    L.push(`- **Score promedio**: ${v.average_score ?? 0}/100`);
    L.push(`- **Por readiness**: production=${v.by_readiness?.production ?? 0}, beta=${v.by_readiness?.beta ?? 0}, alpha=${v.by_readiness?.alpha ?? 0}, prototype=${v.by_readiness?.prototype ?? 0}, concept=${v.by_readiness?.concept ?? 0}`);
    if (v.top_5 && v.top_5.length > 0) {
      L.push(`- **Top 5**: ${v.top_5.map((x) => `${x.vertical} (${x.score}pts, ${x.readiness})`).join(' · ')}`);
    }
    if (v.bottom_5 && v.bottom_5.length > 0) {
      L.push(`- **Bottom 5**: ${v.bottom_5.map((x) => `${x.vertical} (${x.score}pts, ${x.readiness})`).join(' · ')}`);
    }
  }

  L.push('');
  L.push(`## Wedges (escenarios DCF — NO son forecasts)`);
  L.push(`| Wedge | Estado | DCF mid USD | Nota |`);
  L.push(`|---|---|---|---|`);
  for (const x of b.wedges) {
    L.push(`| ${x.name} | ${x.status} | $${x.dcf_usd.mid.toLocaleString('en-US')} | ${x.note} |`);
  }
  L.push('');
  L.push(`## Confianza`);
  L.push(`- Código: 0.9 · Wiring: ${snapshot.valuation.confidence.wiring} · Runtime: 0.95 · Negocio: ${snapshot.valuation.confidence.business}`);
  L.push(`- **Overall: ${snapshot.valuation.confidence.overall}**`);
  L.push('');
  L.push(`## Qué NO entra a la cuenta`);
  L.push(`- "Patent Pending" sin filing receipt → claimed`);
  L.push(`- Token $BYE → blocked (launch gate legal)`);
  L.push(`- ~7.3K ítems Rust huérfanos + código en \`_attic/\` → excluidos del wired_loc`);
  L.push(`- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED`);
  L.push('');
  L.push(`*Generado por \`scripts/ground-truth/collect.mjs\`. Regenerar: \`npm run ground-truth\`.*`);
  return L.join('\n');
}

// ─── Persistencia multi-tenant (Supabase ground_truth_snapshots) ─────────────
// Upsert por (project_id, run_id). Opt-out: --no-persist o "persist": false en
// config. Nunca loguea secretos; falla silenciosa con status degraded.

const NO_PERSIST = ARGS.includes('--no-persist') || CFG.persist === false;

async function persistSnapshot(snapshot) {
  if (NO_PERSIST) return { status: 'skipped', reason: '--no-persist / config.persist=false' };
  const base = envValue('SUPABASE_URL');
  const key = envValue('SUPABASE_SERVICE_ROLE_KEY') || envValue('SUPABASE_SECRET_KEY');
  if (!base || !key) return { status: 'unavailable', reason: 'sin SUPABASE_URL/SUPABASE_*_KEY' };
  const v = snapshot.valuation || {};
  const h = v.headline || {};
  const row = {
    project_id: PROJECT_ID,
    run_id: snapshot.run_id,
    measured_at: snapshot.measured_at,
    git_sha: snapshot.git_sha,
    schema: snapshot.schema,
    scan_root: snapshot.scan_root,
    config_loaded: snapshot.project_config?.loaded ?? false,
    metrics_count: Array.isArray(snapshot.metrics) ? snapshot.metrics.length : null,
    confidence_overall: v.confidence?.overall ?? null,
    floor_usd: h.floor_usd ?? v.replication_cost_usd?.mid_usd ?? null,
    current_realizable_usd: h.current_realizable_usd ?? null,
    scenario_seed_mid_usd: h.scenario_seed_usd?.mid ?? null,
    arr_measured_usd: h.arr_measured_usd ?? null,
    snapshot,
    valuation: v,
    metrics: snapshot.metrics ?? null,
  };
  try {
    const res = await fetch(base.replace(/\/+$/, '') + '/rest/v1/ground_truth_snapshots', {
      method: 'POST',
      headers: {
        apikey: key, Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(row),
    });
    if (!res.ok) {
      return { status: 'degraded', reason: `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}` };
    }
    return { status: 'verified' };
  } catch (e) {
    return { status: 'degraded', reason: String(e.message || e).slice(0, 160) };
  }
}

// ─── Wedge → Oracle: registra las predicciones ARR en :8087 ──────────────────
// Cada wedge con ARR proyectado > 0 registra hasta 3 predicciones
// (custom:wedge_<slug>_arr_y<N>_usd, horizonte 365·N días) en el dominio
// Monetization del business oracle. Cuando el proyecto reporte outcomes
// reales (billing, exports), las predicciones se resuelven solas y el
// learning engine mide accuracy del método dcf-scenario/dcf-auto.
// Dedup: consulta pendientes existentes y salta métricas ya registradas.
// Opt-out: --no-oracle o "oracle": false en config.

const NO_ORACLE = ARGS.includes('--no-oracle') || CFG.oracle === false;

function wedgeSlug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function registerWedgePredictions(wedgesOrq) {
  if (NO_ORACLE) return { status: 'skipped', reason: '--no-oracle / config.oracle=false' };
  const key = envValue('SIDECAR_API_KEY');
  const base = (envValue('RUST_PREDICTION_SIDECAR_URL') || 'http://127.0.0.1:8087').replace(/\/+$/, '');
  if (!key) return { status: 'unavailable', reason: 'sin SIDECAR_API_KEY' };

  // pendientes actuales del proyecto → dedup por métrica
  const pendingMetrics = new Set();
  try {
    const res = await signedFetch(`${base}/api/v1/business/predictions?project_id=${encodeURIComponent(PROJECT_ID)}`, {
      headers: { 'x-sidecar-key': key }, signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data = await res.json();
      for (const p of data.pending || data.predictions || []) pendingMetrics.add(p.metric);
    }
  } catch { /* si falla el GET, registramos igual — el oracle dedup no es crítico */ }

  let registered = 0, skipped = 0, failed = 0;
  const errors = [];
  for (const w of wedgesOrq) {
    if (w.status === 'blocked') continue;
    const slug = wedgeSlug(w.name);
    for (const y of [1, 2, 3]) {
      const mid = w[`arr_y${y}`]?.mid ?? 0;
      if (!mid || mid <= 0) continue;
      const metric = `custom:wedge_${slug}_arr_y${y}_usd`;
      if (pendingMetrics.has(metric)) { skipped++; continue; }
      try {
        const res = await signedFetch(`${base}/api/v1/business/predictions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-sidecar-key': key },
          body: JSON.stringify({
            project_id: PROJECT_ID,
            metric,
            predicted_value: mid,
            horizon_days: 365 * y,
            confidence_pct: w.origin === 'auto' ? 25 : (w.status === 'live' ? 45 : 35),
            method_id: w.origin === 'auto' ? 'dcf-auto' : 'dcf-scenario',
            features: {
              wedge_status: w.status === 'live' ? 1 : 0,
              origin_auto: w.origin === 'auto' ? 1 : 0,
              evidence_billing: (w.evidence?.billing_rows_total ?? 0) > 0 ? 1 : 0,
              evidence_pricing: (w.evidence?.pricing_matches ?? 0) > 0 ? 1 : 0,
              novelty_delta: w.evidence?.ip_novelty_delta ?? 0,
            },
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (res.ok) { registered++; pendingMetrics.add(metric); }
        else { failed++; errors.push(`${w.name}/y${y}: HTTP ${res.status}`); }
      } catch (e) {
        failed++;
        errors.push(`${w.name}/y${y}: ${String(e.message || e).slice(0, 80)}`);
      }
    }
  }
  return {
    status: failed === 0 ? 'verified' : (registered > 0 ? 'degraded' : 'unavailable'),
    registered, skipped_existing: skipped, failed,
    errors: errors.slice(0, 5),
  };
}

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  const run_id = `${DATE}_${randomUUID().slice(0, 8)}`;
  const git = gitSha();

  const repo = sensorRepoMetrics();
  const engine = sensorValuationEngine();
  const reports = sensorReports();
  const runtime = await sensorRuntime();
  const pricing = sensorPricing();
  const billing = await sensorBilling();
  const deploy = await sensorDeployLive();
  const market = await sensorMarketData();
  const ip = sensorPatentForge();
  const census = sensorCensus();
  
  // Sensores nuevos (S13-S15)
  const debtRisk = await sensorDebtRisk();
  const claimsAudit = await sensorClaimsAudit();
  const verticalsReadiness = await sensorVerticalsReadiness();

  const metrics = buildCanonical(repo, engine, reports, runtime, pricing, billing, deploy, market, ip);
  metrics.push(...censusMetrics(census));

  // Orquestador de wedges: evidencia + auto-propuestas antes del DCF.
  const wedgesOrq = orchestrateWedges({ repo, reports, runtime, pricing, billing, deploy, market, ip });
  const wedgesSummary = wedgeOrchestrationSummary(wedgesOrq);
  metrics.push(metric('business.wedges_total', wedgesSummary.total, 'wedges', 'claimed', 'wedge-orchestrator'));
  metrics.push(metric('business.wedges_auto', wedgesSummary.by_origin.auto ?? 0, 'wedges', 'claimed', 'wedge-orchestrator'));
  metrics.push(metric('business.wedges_with_billing_evidence', wedgesSummary.with_billing_evidence, 'wedges', 'verified', 'wedge-orchestrator'));
  metrics.push(metric('business.wedges_status_warnings', wedgesSummary.status_warnings.length, 'count', 'verified', 'wedge-orchestrator'));

  const { valuation } = valuate(metrics, repo, reports, runtime, wedgesOrq);

  const snapshot = {
    run_id, measured_at: new Date().toISOString(), git_sha: git,
    schema: 'ground-truth/v1',
    project_id: PROJECT_ID,
    scan_root: SCAN_ROOT === ENGINE_ROOT ? '.' : SCAN_ROOT,
    project_config: { path: PROJECT.path ? path.relative(process.cwd(), PROJECT.path) : null, loaded: PROJECT.loaded },
    repo, engine: engine.status === 'verified' ? { status: 'verified', sloc: engineSloc(engine.data) } : engine,
    reports, runtime,
    billing_summary: billing.status === 'verified'
      ? { mrr_usd: billing.mrr_usd, arr_usd: billing.arr_usd, one_time: billing.one_time_revenue_usd,
          tables: Object.fromEntries(Object.entries(billing.tables || {}).map(([k, v]) => [k, v.rows ?? v.error])) }
      : { status: billing.status, reason: billing.reason },
    pricing_summary: { status: pricing.status, points: pricing.extracted_price_points },
    deploy_summary: deploy.status === 'verified' || deploy.status === 'degraded'
      ? { status: deploy.status, up: (deploy.targets || []).filter((t) => t.status === 'up').length, total: (deploy.targets || []).length }
      : { status: deploy.status, reason: deploy.reason },
    market_summary: market.status === 'verified'
      ? { status: 'verified', sources: market.sources_retrieved_total, queries_ok: (market.queries || []).filter((q) => q.status === 'ok').length }
      : { status: market.status, reason: market.reason },
    ip_summary: ip.status === 'verified'
      ? { status: 'verified', novelty_delta: ip.novelty_delta, semantic_novelty_delta: ip.semantic_novelty_delta, fto_risk: ip.fto_risk, age_days: ip.age_days }
      : { status: ip.status, reason: ip.reason },
    metrics, valuation,
    census: census.census || null,
    debt_risk: debtRisk,
    claims_audit: claimsAudit,
    verticals_readiness: verticalsReadiness,
    wedges_orchestration: wedgesSummary,
    wedges: wedgesOrq.map((w) => ({
      name: w.name, status: w.status, origin: w.origin || 'config',
      note: w.note, status_audit: w.status_audit,
      evidence: w.evidence ? {
        pricing_matches: w.evidence.pricing_matches,
        billing_rows_total: w.evidence.billing_rows_total,
        billing_tables: w.evidence.billing_tables,
        market_sources: w.evidence.market_sources,
        ip_novelty_delta: w.evidence.ip_novelty_delta,
        deploy_targets_up: w.evidence.deploy_targets_up,
      } : null,
    })),
  };

  const persisted = await persistSnapshot(snapshot);
  snapshot.persistence = persisted;

  // Wedge → Oracle: predicciones ARR al prediction sidecar (se auto-validan).
  const oracleReg = await registerWedgePredictions(wedgesOrq);
  snapshot.oracle = oracleReg;

  fs.mkdirSync(GT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(VALUATION_MD), { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(snapshot, null, 2));
  fs.writeFileSync(VALUATION_JSON, JSON.stringify({
    schema: 'valuation-latest/v1', project_id: PROJECT_ID, run_id, measured_at: snapshot.measured_at, git_sha: git,
    metrics, valuation,
  }, null, 2));
  fs.writeFileSync(VALUATION_MD, renderMd(snapshot));

  // ─── FASE 2: Logging de predicción ───────────────────────────────────────
  try {
    const predictionEntry = logPrediction({
      domain: 'valuation',
      predicted: {
        piso_usd: valuation.replication_cost_usd.mid_usd,
        realizable_usd: valuation.business_dcf_usd.mid,
        seed_scenario_usd: valuation.headline.scenario_seed_usd.mid,
        arr_usd: valuation.headline.arr_measured_usd ?? 0,
        confidence_overall: valuation.confidence.overall,
      },
      confidence_pct: valuation.confidence.overall * 100,
      method: 'ground-truth-engine',
      snapshot_id: run_id,
      source: 'collect.mjs',
      git_sha: git,
      inputs: {
        total_lines: repo.total_lines,
        wired_lines: repo.wired_lines ?? repo.total_lines,
        services_up: runtime.services.filter((x) => x.status === 'up').length,
        debt_score: debtRisk.aggregate_score,
        claims_verified: claimsAudit.verified,
        verticals_avg: verticalsReadiness.average_score,
      },
    });
    // No bloquear si falla el logging
  } catch (err) {
    console.warn('Warning: failed to log prediction:', err.message);
  }

  // ─── FASE 3: Hash-chain tamper-evident ───────────────────────────────────
  let chainLink = null;
  try {
    chainLink = appendToChain({
      run_id,
      timestamp: snapshot.measured_at,
      snapshot,
      valuation_md_path: VALUATION_MD,
    });
  } catch (err) {
    console.warn('Warning: failed to append to chain:', err.message);
  }

  if (JSON_ONLY) {

    console.log(JSON.stringify({ run_id, metrics_count: metrics.length, valuation: valuation.headline }, null, 2));
    return;
  }

  console.log('ground-truth ' + run_id);
  console.log('  repo:      ' + repo.total_lines.toLocaleString('en-US') + ' lineas / ' + repo.total_files.toLocaleString('en-US') + ' archivos (' + repo.test_files + ' tests)');
  console.log('  runtime:   ' + runtime.services.filter((x) => x.status === 'up').length + '/' + runtime.services.length + ' servicios UP');
  console.log('  engine:    ' + engine.status);
  console.log('  billing:   ' + billing.status + (billing.status === 'verified' ? ' — ARR $' + (billing.arr_usd ?? 0).toLocaleString('en-US') : ''));
  console.log('  debt:      score ' + (debtRisk.aggregate_score ?? 'N/A') + ' — ' + (debtRisk.severity ?? 'N/A'));
  console.log('  claims:    ' + (claimsAudit.verified ?? 0) + ' verified / ' + (claimsAudit.claimed ?? 0) + ' claimed / ' + (claimsAudit.superseded ?? 0) + ' superseded');
  console.log('  verticals: avg ' + (verticalsReadiness.average_score ?? 0) + '/100 — ' + (verticalsReadiness.by_readiness?.production ?? 0) + ' production-ready');
  console.log('  piso:      $' + valuation.replication_cost_usd.mid_usd.toLocaleString('en-US') + ' (replicacion)');
  console.log('  escenario: $' + valuation.headline.scenario_seed_usd.mid.toLocaleString('en-US') + ' (seed, si hay GTM)');
  console.log('  persist:   ' + persisted.status + (persisted.reason ? ' (' + persisted.reason + ')' : ''));
  console.log('  oracle:    ' + oracleReg.status + ` (${oracleReg.registered ?? 0} preds registradas, ${oracleReg.skipped_existing ?? 0} ya pendientes)`);
  
  // Mostrar estado de calibración si existe
  try {
    const calibReport = getCalibrationReport();
    if (calibReport.status === 'computed' && calibReport.matched > 0) {
      const accuracies = Object.values(calibReport.by_method)
        .map(m => m.accuracy_pct.toFixed(0) + '%')
        .join(', ');
      console.log('  calibrate: ' + calibReport.matched + ' matched events — avg accuracy ' + accuracies);
    } else {
      console.log('  calibrate: sin eventos reales — predicción logged');
    }
  } catch (err) {
    console.log('  calibrate: sin eventos reales — predicción logged');
  }

  // Mostrar estado de la cadena tamper-evident
  try {
    const verification = verifyChain();
    if (verification.status === 'verified') {
      console.log('  chain:     ' + verification.links + ' links verificados — íntegra ✓');
    } else if (verification.status === 'tampered') {
      console.log('  chain:     TAMPERED — ' + verification.errors.length + ' errors detectados ⚠️');
    } else {
      console.log('  chain:     genesis — primera tasación registrada');
    }
  } catch (err) {
    console.log('  chain:     error en verificación');
  }
  
  console.log('  outputs:   ' + path.relative(process.cwd(), JSON_OUT));
  console.log('             ' + path.relative(process.cwd(), VALUATION_JSON));
  console.log('             ' + path.relative(process.cwd(), VALUATION_MD));
}

main().catch((e) => { console.error('ground-truth failed:', e); process.exit(1); });
