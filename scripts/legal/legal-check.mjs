#!/usr/bin/env node
/**
 * legal-check.mjs — Gate legal por vertical.
 *
 * Lee .harness/facts.json (rutas dashboard públicas generadas desde disco) y
 * .harness/legal-gate.json (declaración de riesgos + estado por vertical).
 * Produce la matriz vertical → riesgos → cobertura legal.
 *
 * Veredictos por vertical:
 *   ✅ covered  — todos los requisitos del/los riesgo(s) evaluados OK
 *   🟡 partial  — tiene riesgos declarados con pendientes
 *   🔴 pending  — tiene riesgos declarados y status pending (sin evaluación)
 *   ⚪ exempt   — en exempt_verticals (sin riesgo específico declarado)
 *   ❓ missing  — dashboard público SIN entrada en legal-gate.json
 *
 * Exit code: 0 default; --strict sale 1 si hay verticales publicadas con
 * status pending o missing (los claims de esas verticales no deberían
 * venderse como producto terminado).
 *
 * Uso:
 *   node scripts/legal/legal-check.mjs           # reporte humano
 *   node scripts/legal/legal-check.mjs --json
 *   node scripts/legal/legal-check.mjs --strict  # gate: falla con pending/missing
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JSON_OUT = process.argv.includes('--json');
const STRICT = process.argv.includes('--strict');

const FACTS = join(ROOT, '.harness', 'facts.json');
const GATE = join(ROOT, '.harness', 'legal-gate.json');

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

// Riesgo por keyword sobre el nombre de la vertical (dashboard route).
const RISK_KEYWORDS = [
  { risk: 'minors', match: /family|school|children|kid/i },
  { risk: 'casino', match: /casino|gaming|bet/i },
  { risk: 'crypto', match: /wallet|zkp|nft|crypto|token/i },
  { risk: 'esg', match: /carbon|esg|eco|sustain/i },
  { risk: 'health', match: /health|medical|clinic/i },
  { risk: 'payments', match: /billing|payment|fintech|wallet|checkout/i },
  { risk: 'energy', match: /energy|tv-fleet|beds/i },
];

function inferredRisks(verticalId) {
  return RISK_KEYWORDS.filter((k) => k.match.test(verticalId)).map((k) => k.risk);
}

function verdictFor(entry, verticalId) {
  if (!entry) {
    const risks = inferredRisks(verticalId);
    return risks.length ? { verdict: 'missing', risks, detail: 'sin entrada en legal-gate.json' } : { verdict: 'exempt', risks: [], detail: 'sin riesgo inferido ni entrada' };
  }
  if (entry.status === 'exempt') return { verdict: 'exempt', risks: entry.risks ?? [], detail: entry.notes ?? '' };
  if (entry.status === 'covered') return { verdict: 'covered', risks: entry.risks ?? [], detail: entry.notes ?? '' };
  if (entry.status === 'partial') return { verdict: 'partial', risks: entry.risks ?? [], detail: entry.notes ?? '' };
  return { verdict: 'pending', risks: entry.risks ?? inferredRisks(verticalId), detail: entry.notes ?? '' };
}

const facts = readJson(FACTS);
const gate = readJson(GATE);
if (!facts?.routes?.dashboard) {
  console.error('No se pudo leer .harness/facts.json — correr npm run docs:gen');
  process.exit(2);
}
if (!gate) {
  console.error('No existe .harness/legal-gate.json');
  process.exit(2);
}

const dashboards = facts.routes.dashboard; // ids sin /dashboard/ prefix
const exemptSet = new Set(gate.exempt_verticals ?? []);
const byId = new Map((gate.verticals ?? []).map((v) => [v.id, v]));

const rows = [];
for (const id of dashboards) {
  if (exemptSet.has(id)) {
    rows.push({ id, verdict: 'exempt', risks: [], detail: 'exempt_verticals' });
    continue;
  }
  const v = verdictFor(byId.get(id), id);
  rows.push({ id, ...v });
}

const counts = {};
for (const r of rows) counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;
const blockers = rows.filter((r) => r.verdict === 'pending' || r.verdict === 'missing');

if (JSON_OUT) {
  console.log(JSON.stringify({ generated_at: new Date().toISOString(), counts, global_pending: gate.global_pending ?? [], rows }, null, 2));
} else {
  console.log('=== ByeBut legal:check — matriz legal por vertical ===\n');
  console.log(`${'vertical'.padEnd(22)} ${'veredicto'.padEnd(9)} ${'riesgos'.padEnd(28)} detalle`);
  console.log('-'.repeat(110));
  for (const r of rows.sort((a, b) => rank(a.verdict) - rank(b.verdict) || a.id.localeCompare(b.id))) {
    const mark = { covered: '✅', partial: '🟡', pending: '🔴', exempt: '⚪', missing: '❓' }[r.verdict];
    console.log(`${r.id.padEnd(22)} ${mark} ${r.verdict.padEnd(7)} ${(r.risks.join(',') || '-').padEnd(28)} ${r.detail.slice(0, 60)}`);
  }
  console.log('-'.repeat(110));
  console.log(`Resumen: ${Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' · ')}`);
  if (gate.global_pending?.length) {
    console.log('\nDecisiones legales globales abiertas:');
    for (const g of gate.global_pending) console.log(`  - ${g}`);
  }
  if (blockers.length) {
    console.log(`\nBloquean publicación como producto terminado: ${blockers.map((b) => b.id).join(', ')}`);
  }
}

function rank(v) {
  return { pending: 0, missing: 1, partial: 2, covered: 3, exempt: 4 }[v] ?? 5;
}

process.exit(STRICT && blockers.length ? 1 : 0);
