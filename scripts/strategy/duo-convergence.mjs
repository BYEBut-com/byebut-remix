#!/usr/bin/env node
/**
 * duo-convergence.mjs — medición de convergencia del Duo Engine.
 *
 * Lee `.agents/data/duo_traces.jsonl` (una línea JSON por debate
 * registrado por DuoOrchestrator::persist_duo_trace) y reporta:
 *
 *   - convergencia global y por par (approve / revise_exhausted /
 *     reject / proposer_failed / pending_approval / timeout)
 *   - ventana reciente (--last N trazas, --since ISO fecha)
 *
 * NOTA: `duo_traces.jsonl` no guarda wall-time por debate (sí está en
 * `.agents/data/duo/<task_id>.json` por si se quiere profundizar).
 *
 * Uso:
 *   node scripts/strategy/duo-convergence.mjs
 *   node scripts/strategy/duo-convergence.mjs --last 50
 *   node scripts/strategy/duo-convergence.mjs --since 2026-12-10
 *
 * Exit 0 siempre — es un reporte, no un gate.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TRACES = path.join(ROOT, '.agents/data/duo_traces.jsonl');

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (!existsSync(TRACES)) {
  console.log(`[duo-convergence] no existe ${TRACES} — el orchestrator aún no registró debates`);
  process.exit(0);
}

const lastN = argValue('--last') ? Number(argValue('--last')) : null;
const since = argValue('--since') || null;

const traces = readFileSync(TRACES, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => {
    try {
      return JSON.parse(l);
    } catch {
      return null;
    }
  })
  .filter(Boolean)
  .filter((t) => !since || (t.ts || '') >= since)
  .slice(-(lastN ?? Infinity));

if (!traces.length) {
  console.log('[duo-convergence] sin trazas en el filtro pedido');
  process.exit(0);
}

const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—');

function bucket() {
  return { n: 0, converged: 0, verdicts: {} };
}
function add(b, t) {
  b.n++;
  if (t.converged) b.converged++;
  const v = t.final_verdict || 'unknown';
  b.verdicts[v] = (b.verdicts[v] || 0) + 1;
}
function report(label, b) {
  const verdicts = Object.entries(b.verdicts)
    .sort((a, c) => c[1] - a[1])
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  console.log(
    `${label.padEnd(14)} n=${String(b.n).padStart(4)}  conv=${pct(b.converged, b.n).padStart(4)}  ${verdicts}`
  );
}

const all = bucket();
const byPair = new Map();
for (const t of traces) {
  add(all, t);
  const p = t.pair || 'custom';
  if (!byPair.has(p)) byPair.set(p, bucket());
  add(byPair.get(p), t);
}

console.log(`[duo-convergence] ${traces.length} trazas${since ? ` desde ${since}` : ''}${lastN ? ` (últimas ${lastN})` : ''}`);
console.log('─'.repeat(100));
report('GLOBAL', all);
console.log('─'.repeat(100));
for (const [pair, b] of [...byPair.entries()].sort((a, c) => c[1].n - a[1].n)) {
  report(pair, b);
}
console.log('─'.repeat(100));
console.log(' verdicts: approve=converge · revise_exhausted=se agotaron rondas · reject=verifiers en error · proposer_failed=proposer cayó · pending_approval=esperando humano');
