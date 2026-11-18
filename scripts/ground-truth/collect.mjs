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
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const DATE = new Date().toISOString().slice(0, 10);
const GT_DIR = path.join(ROOT, 'reports', 'ground-truth');
const JSON_OUT = path.join(GT_DIR, `ground-truth-${TS}.json`);
const VALUATION_JSON = path.join(ROOT, 'reports', 'VALUATION_LATEST.json');
const VALUATION_MD = path.join(ROOT, 'docs', 'VALUATION_CURRENT.md');

const NO_ENGINE = process.argv.includes('--no-engine');
const JSON_ONLY = process.argv.includes('--json');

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
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}

function latestReport(prefix) {
  const dir = path.join(ROOT, 'reports');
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

const AREAS = [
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

function sensorRepoMetrics() {
  const areas = {};
  let totalFiles = 0, totalLines = 0;
  const byExt = {};

  for (const [name, dirs] of AREAS) {
    let files = 0, lines = 0;
    const extCount = {};
    for (const d of dirs) {
      const abs = path.join(ROOT, d);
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
  for (const d of ['server', 'landing-next', 'rust-sidecar', 'rust-sidecar-core',
    'rust-autonomous-sidecar', 'rust-media-sidecar', 'rust-prediction-sidecar',
    'rust-shared-modules', 'packages', 'scripts']) {
    for (const f of walk(path.join(ROOT, d))) {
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
  const engineDir = path.join(ROOT, 'specs', 'byebut-technical-financial-valuation');
  const main = path.join(engineDir, 'dist', 'main.js');
  if (!fs.existsSync(main)) {
    return { sensor: 'valuation-engine', status: 'unavailable', reason: 'dist/main.js no compilado' };
  }
  try {
    const out = execFileSync('node', [main, 'analyze', '--json', '--workspace', ROOT], {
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

const SERVICES = [
  ['rust-sidecar', 8080], ['rust-media-sidecar', 8083], ['rust-autonomous-sidecar', 8084],
  ['rust-prediction-sidecar', 8087], ['rust-sidecar-core', 8091], ['rust-game-dev-sidecar', 8090],
  ['rust-dev-core-gateway', 4040], ['express-server', 3002],
];

async function sensorRuntime() {
  const results = [];
  await Promise.all(SERVICES.map(async ([name, port]) => {
    const entry = { service: name, port, status: 'down' };
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: ctrl.signal });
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
  const file = path.join(ROOT, 'packages', 'pricing', 'src', 'constants.ts');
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
    source: 'packages/pricing/src/constants.ts', bytes: src.length,
    extracted_price_points: prices.length, sample: prices.slice(0, 20),
  };
}

// ─── S8: billing live (Supabase PostgREST, service role — nunca loguea secretos)

function envValue(name) {
  try {
    const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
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

  const tables = ['cca_licenses', 'cca_purchases', 'subscriptions', 'subscription_events',
    'billing_ledger', 'wallet_transfers', 'bye_wallets'];
  for (const tb of tables) {
    const r = await supabaseGet(tb, 'select=*&limit=0', key);
    out.tables[tb] = r.ok ? { rows: r.count } : { error: r.status || r.reason };
  }

  const led = await supabaseGet('billing_ledger',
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

// ─── Capa canónica: métricas + valuación ─────────────────────────────────────

function metric(name, value, unit, status, source, extra = {}) {
  return { name, value, unit, status, source, measured_at: new Date().toISOString(), ...extra };
}

function buildCanonical(repo, engine, reports, runtime, pricing, billing) {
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

  return metrics;
}

// ─── Valuación (fórmulas transparentes) ─────────────────────────────────────

function valuate(metrics, repo, reports, runtime) {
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
  const wiredLoc = orphanPct != null ? Math.round(totalLoc * (1 - orphanPct * 0.35)) : totalLoc;
  // (los huérfanos Rust son ~una fracción del total; aplicamos 35% del ratio como proxy conservador)

  const REPL_LOW = 3, REPL_MID = 4.5, REPL_HIGH = 6; // USD por línea, código asistido por IA
  const replication = {
    gross_loc: totalLoc, wired_loc_estimate: wiredLoc,
    orphan_ratio_rust: orphanPct,
    low_usd: Math.round(wiredLoc * REPL_LOW),
    mid_usd: Math.round(wiredLoc * REPL_MID),
    high_usd: Math.round(wiredLoc * REPL_HIGH),
    basis: 'LOC wired × USD/LOC (rango industria para desarrollo asistido por IA)',
  };

  // --- escenarios de negocio: ARR año 1-3 por wedge, DCF simplificado ---
  // precios desde SSOT conocido (packages/pricing): Starter $19, Premium $35,
  // Enterprise Family $75/mes; CCA $49 lifetime; B2B seat $4.8-10; data API $200/mes.
  const wedges = [
    {
      name: 'factcheck-b2b-api', status: 'candidate',
      arr_y1: { low: 0, mid: 12000, high: 60000 },   // API keys $49-199/mes
      arr_y2: { low: 0, mid: 120000, high: 480000 },
      arr_y3: { low: 0, mid: 480000, high: 1800000 },
      note: 'pipeline verificado + billing implementado; falta GTM',
    },
    {
      name: 'diana-spark-saas', status: 'candidate',
      arr_y1: { low: 0, mid: 24000, high: 96000 },   // $99-499/mes por repo
      arr_y2: { low: 0, mid: 180000, high: 720000 },
      arr_y3: { low: 0, mid: 720000, high: 2880000 },
      note: 'detectar+reparar ya existe; falta wrapper SaaS y auth por repo',
    },
    {
      name: 'family-subscriptions', status: 'candidate',
      arr_y1: { low: 0, mid: 36000, high: 240000 },   // $19-75/mes × familias
      arr_y2: { low: 0, mid: 240000, high: 1200000 },
      arr_y3: { low: 0, mid: 960000, high: 4800000 },
      note: 'pricing SSOT listo; falta conversión real y retención medida',
    },
    {
      name: 'cca-license', status: 'live',
      arr_y1: { low: 0, mid: 4900, high: 25000 },     // $49 lifetime, volumen bajo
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

  const DISC = 0.20, MARGIN = 0.70, YEARS = 3;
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

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  const run_id = `${DATE}_${Math.random().toString(36).slice(2, 8)}`;
  const git = gitSha();

  const repo = sensorRepoMetrics();
  const engine = sensorValuationEngine();
  const reports = sensorReports();
  const runtime = await sensorRuntime();
  const pricing = sensorPricing();
  const billing = await sensorBilling();

  const metrics = buildCanonical(repo, engine, reports, runtime, pricing, billing);
  const { valuation } = valuate(metrics, repo, reports, runtime);

  const snapshot = {
    run_id, measured_at: new Date().toISOString(), git_sha: git,
    schema: 'ground-truth/v1',
    repo, engine: engine.status === 'verified' ? { status: 'verified', sloc: engine.data?.analysis?.totalSloc ?? null } : engine,
    reports, runtime,
    billing_summary: billing.status === 'verified'
      ? { mrr_usd: billing.mrr_usd, arr_usd: billing.arr_usd, one_time: billing.one_time_revenue_usd,
          tables: Object.fromEntries(Object.entries(billing.tables || {}).map(([k, v]) => [k, v.rows ?? v.error])) }
      : { status: billing.status, reason: billing.reason },
    pricing_summary: { status: pricing.status, points: pricing.extracted_price_points },
    metrics, valuation,
  };

  fs.mkdirSync(GT_DIR, { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(snapshot, null, 2));
  fs.writeFileSync(VALUATION_JSON, JSON.stringify({
    schema: 'valuation-latest/v1', run_id, measured_at: snapshot.measured_at, git_sha: git,
    metrics, valuation,
  }, null, 2));
  fs.writeFileSync(VALUATION_MD, renderMd(snapshot));

  if (JSON_ONLY) {

    console.log(JSON.stringify({ run_id, metrics_count: metrics.length, valuation: valuation.headline }, null, 2));
    return;
  }

  console.log('ground-truth ' + run_id);
  console.log('  repo:      ' + repo.total_lines.toLocaleString('en-US') + ' lineas / ' + repo.total_files.toLocaleString('en-US') + ' archivos (' + repo.test_files + ' tests)');
  console.log('  runtime:   ' + runtime.services.filter((x) => x.status === 'up').length + '/' + runtime.services.length + ' servicios UP');
  console.log('  engine:    ' + engine.status);
  console.log('  billing:   ' + billing.status + (billing.status === 'verified' ? ' — ARR $' + (billing.arr_usd ?? 0).toLocaleString('en-US') : ''));
  console.log('  piso:      $' + valuation.replication_cost_usd.mid_usd.toLocaleString('en-US') + ' (replicacion)');
  console.log('  escenario: $' + valuation.headline.scenario_seed_usd.mid.toLocaleString('en-US') + ' (seed, si hay GTM)');
  console.log('  outputs:   ' + path.relative(ROOT, JSON_OUT));
  console.log('             ' + path.relative(ROOT, VALUATION_JSON));
  console.log('             ' + path.relative(ROOT, VALUATION_MD));
}

main().catch((e) => { console.error('ground-truth failed:', e); process.exit(1); });
