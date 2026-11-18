#!/usr/bin/env node
/**
 * gate.mjs — Wiring Gate: ratchet de deuda de conexiones.
 *
 * Compara reports/wiring-contract-latest.json contra baseline.json.
 * Falla (exit 1) si cualquier métrica de deuda AUMENTA respecto al
 * baseline. Si mejora, sugiere fijar el nuevo baseline.
 *
 * Reglas:
 *   rust_orphans_total            no puede subir
 *   express_routes_uncalled        no puede subir
 *   frontend_calls_missing_backend debe ser 0 siempre
 *   env_vars_missing               no puede subir
 *   dead_file_candidates           no puede subir
 *
 * Uso:
 *   node scripts/wiring-contract/gate.mjs           # check
 *   node scripts/wiring-contract/gate.mjs --update  # fija baseline al valor actual
 *
 * Pensado para correr en loop.mjs, CI o pre-commit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = path.join(DIR, 'baseline.json');
const CONTRACT = path.join(ROOT, 'reports', 'wiring-contract-latest.json');
const UPDATE = process.argv.includes('--update');

const RULES = [
  ['rust_orphans_total', 'ítems Rust huérfanos (audit)', 'down'],
  ['rust_dead_items_real', 'ítems Rust muertos reales', 'down'],
  ['express_routes_uncalled_by_frontend', 'rutas Express sin consumidor', 'down'],
  ['env_vars_missing', 'env vars sin definir', 'down'],
  ['dead_file_candidates', 'archivos candidatos a poda', 'down'],
];

function loadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

const contract = loadJson(CONTRACT);
if (!contract) {
  console.error('no hay reports/wiring-contract-latest.json — corré build-contract.mjs primero');
  process.exit(2);
}

const cur = contract.metrics || {};

// missing-backend es regla absoluta: nunca puede ser > 0
if ((cur.frontend_calls_missing_backend ?? 0) > 0) {
  console.error(`✗ WIRING GATE FAIL — frontend_calls_missing_backend = ${cur.frontend_calls_missing_backend} (debe ser 0)`);
  process.exit(1);
}

if (UPDATE || !fs.existsSync(BASELINE)) {
  const baseline = {
    schema: 'wiring-baseline/v1',
    set_at: new Date().toISOString(),
    git_sha: contract.git_sha,
    metrics: Object.fromEntries(Object.entries(cur).filter(([k]) => typeof cur[k] === 'number')),
  };
  fs.writeFileSync(BASELINE, JSON.stringify(baseline, null, 2));
  console.log(`${fs.existsSync(BASELINE) && !UPDATE ? 'baseline inicial' : 'baseline actualizado'} → scripts/wiring-contract/baseline.json`);
  if (!UPDATE) process.exit(0);
}

const base = loadJson(BASELINE);
if (!base) { console.error('baseline.json ilegible'); process.exit(2); }
const bm = base.metrics || {};

let fails = 0;
const rows = [];
for (const [key, label, dir] of RULES) {
  const c = cur[key];
  const b = bm[key];
  if (typeof c !== 'number' || typeof b !== 'number') continue;
  const delta = c - b;
  const worse = delta > 0;
  const better = delta < 0;
  if (worse) fails++;
  rows.push({ label, key, base: b, cur: c, delta, status: worse ? 'WORSE' : better ? 'better' : 'same' });
}

console.log(`Wiring Gate — baseline ${base.set_at?.slice(0, 10)} (git ${base.git_sha}) vs actual ${contract.generated_at?.slice(0, 10)} (git ${contract.git_sha})`);
console.log('');
for (const r of rows) {
  const mark = r.status === 'WORSE' ? '✗' : r.status === 'better' ? '↓' : '·';
  const d = r.delta === 0 ? '±0' : (r.delta > 0 ? '+' : '') + r.delta;
  console.log(`  ${mark} ${r.label.padEnd(38)} ${String(r.base).padStart(7)} → ${String(r.cur).padStart(7)}  (${d})`);
}
console.log('');

if (fails > 0) {
  console.error(`✗ WIRING GATE FAIL — ${fails} métrica(s) de deuda empeoraron. La deuda de conexiones solo puede bajar.`);
  console.error('  Si el aumento es intencional: node scripts/wiring-contract/gate.mjs --update');
  process.exit(1);
}

const improved = rows.filter((r) => r.status === 'better').length;
if (improved > 0) {
  console.log(`✓ gate OK — ${improved} métrica(s) mejoraron. Fijá el nuevo baseline: node scripts/wiring-contract/gate.mjs --update`);
} else {
  console.log('✓ gate OK — deuda de conexiones estable (sin regresiones)');
}
process.exit(0);
