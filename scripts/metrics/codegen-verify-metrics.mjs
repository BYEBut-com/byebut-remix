#!/usr/bin/env node
/**
 * BEC P0-4 — baseline/A-B de hallucination rate del codegen verifier.
 *
 * Lee `.local-runtime/codegen_verify_metrics.jsonl` (una línea por
 * verify run, escrita por codegen_verifier.rs) y reporta:
 *   - runs totales, pass rate
 *   - unresolved_imports totales y por code_file (tasa de alucinación)
 *   - distribución por día (para comparar antes/después del Import
 *     Manifest + verifier nivel 3/4 — commits e9e53cc4, 10e2a477)
 *
 * Uso: node scripts/metrics/codegen-verify-metrics.mjs [--json] [--days N]
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const METRICS = join(ROOT, '.local-runtime', 'codegen_verify_metrics.jsonl');
const asJson = process.argv.includes('--json');
const daysIdx = process.argv.indexOf('--days');
const days = daysIdx > -1 ? parseInt(process.argv[daysIdx + 1], 10) : null;

if (!existsSync(METRICS)) {
  console.log('sin métricas todavía — codegen_verifier empieza a escribir tras el deploy del binario nuevo');
  process.exit(0);
}

const cutoff = days ? Date.now() - days * 86_400_000 : 0;
const rows = readFileSync(METRICS, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((r) => r && r.ts_ms >= cutoff);

if (rows.length === 0) {
  console.log('sin registros en la ventana pedida');
  process.exit(0);
}

const total = rows.length;
const passed = rows.filter((r) => r.passed).length;
const codeFiles = rows.reduce((a, r) => a + (r.code_files || 0), 0);
const unresolved = rows.reduce((a, r) => a + (r.unresolved_imports || 0), 0);
const errors = rows.reduce((a, r) => a + (r.errors || 0), 0);
const hallucinationRate = codeFiles ? (unresolved / codeFiles) * 100 : 0;

// Por día (UTC)
const byDay = new Map();
for (const r of rows) {
  const d = new Date(r.ts_ms).toISOString().slice(0, 10);
  const b = byDay.get(d) || { runs: 0, passed: 0, code_files: 0, unresolved: 0 };
  b.runs += 1;
  b.passed += r.passed ? 1 : 0;
  b.code_files += r.code_files || 0;
  b.unresolved += r.unresolved_imports || 0;
  byDay.set(d, b);
}

const report = {
  window_days: days,
  runs: total,
  pass_rate_pct: +((passed / total) * 100).toFixed(1),
  code_files: codeFiles,
  unresolved_imports: unresolved,
  hallucination_rate_pct: +hallucinationRate.toFixed(2),
  total_errors: errors,
  by_day: Object.fromEntries([...byDay.entries()].sort()),
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`codegen verify metrics — ${days ? `últimos ${days}d` : 'todo'}`);
  console.log(`  runs:              ${total}`);
  console.log(`  pass rate:         ${report.pass_rate_pct}%`);
  console.log(`  code files:        ${codeFiles}`);
  console.log(`  unresolved imports:${unresolved}  (alucinación: ${report.hallucination_rate_pct}%)`);
  console.log(`  errores totales:   ${errors}`);
  console.log('\n  por día:');
  for (const [d, b] of [...byDay.entries()].sort()) {
    const rate = b.code_files ? ((b.unresolved / b.code_files) * 100).toFixed(1) : '0.0';
    console.log(`    ${d}  runs=${b.runs} pass=${((b.passed / b.runs) * 100).toFixed(0)}% code=${b.code_files} unresolved=${b.unresolved} (${rate}%)`);
  }
}
