#!/usr/bin/env node
/**
 * duo-distill-traces.mjs
 *
 * Destila trazas de `.agents/data/duo_traces.jsonl` en métricas de aprendizaje
 * y pares de entrenamiento (convergidos tras revisión vs. estancados).
 *
 * Uso:
 *   node scripts/duo-distill-traces.mjs [--json]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TRACES_JSONL = path.join(ROOT, '.agents', 'data', 'duo_traces.jsonl');
const asJson = process.argv.includes('--json');

if (!fs.existsSync(TRACES_JSONL)) {
  const empty = {
    ok: true,
    total_traces: 0,
    converged_first_round: 0,
    converged_after_revise: 0,
    not_converged: 0,
    by_pair: {},
    message: 'Sin trazas en .agents/data/duo_traces.jsonl todavía.',
  };
  console.log(JSON.stringify(empty, null, 2));
  process.exit(0);
}

const lines = fs
  .readFileSync(TRACES_JSONL, 'utf8')
  .split(/\r?\n/)
  .filter((l) => l.trim().length > 0);

const stats = {
  ok: true,
  total_traces: 0,
  converged_first_round: 0,
  converged_after_revise: 0,
  not_converged: 0,
  by_pair: {},
};

for (const line of lines) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  stats.total_traces += 1;
  const pair = String(entry.pair || entry.name || 'unknown');
  const rounds = Number(entry.rounds_run || 1);
  const converged = Boolean(entry.converged);

  if (!stats.by_pair[pair]) {
    stats.by_pair[pair] = { total: 0, converged: 0, after_revise: 0, failed: 0 };
  }
  stats.by_pair[pair].total += 1;

  if (converged) {
    stats.by_pair[pair].converged += 1;
    if (rounds > 1) {
      stats.converged_after_revise += 1;
      stats.by_pair[pair].after_revise += 1;
    } else {
      stats.converged_first_round += 1;
    }
  } else {
    stats.not_converged += 1;
    stats.by_pair[pair].failed += 1;
  }
}

if (asJson) {
  console.log(JSON.stringify(stats, null, 2));
} else {
  console.log(`Trazas Dúo analizadas: ${stats.total_traces}`);
  console.log(`  Convergidas en R1:      ${stats.converged_first_round}`);
  console.log(`  Convergidas tras revise:${stats.converged_after_revise} (oro para SFT/DPO)`);
  console.log(`  No convergidas:         ${stats.not_converged}`);
  console.log('Por par:', JSON.stringify(stats.by_pair, null, 2));
}
