#!/usr/bin/env node
// pattern-predictor.mjs — predice éxito de patrones de mejora usando prediction sidecar.
// Uso: node scripts/strategy/pattern-predictor.mjs [--top 5] [--threshold 0.6]
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
try { process.loadEnvFile('.env'); } catch {}

const PRED_BASE = process.env.PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY };

const args = process.argv.slice(2);
const TOP = parseInt(args[args.indexOf('--top') + 1] || '5', 10);
const THRESHOLD = parseFloat(args[args.indexOf('--threshold') + 1] || '0.6');

const STATS_PATH = path.join(ROOT, 'reports', 'improvement-pattern-stats.json');
const stats = existsSync(STATS_PATH) ? JSON.parse(readFileSync(STATS_PATH, 'utf8')).patterns || {} : {};

async function predictPatternSuccess(patternId, stats) {
  const s = stats[patternId] || { failed: 0, implemented: 0, rejected: 0 };
  const total = (s.failed || 0) + (s.implemented || 0) + (s.rejected || 0);
  const successRate = total > 0 ? (s.implemented || 0) / total : 0;
  
  const body = {
    domain: 'improvement_patterns',
    query: `Will pattern ${patternId} succeed?`,
    context: JSON.stringify({ pattern_id: patternId, stats: s, success_rate }),
    confidence_interval: 0.9,
  };
  
  try {
    const r = await fetch(`${PRED_BASE}/api/v1/predictions/classify`, {
      method: 'POST', headers: H, body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    return { patternId, prediction: j.label || j.class || 'unknown', confidence: j.confidence || 0, successRate };
  } catch (e) {
    // Fallback a stats-based si prediction sidecar no responde
    const label = successRate > 0.5 ? 'success' : 'failure';
    return { patternId, prediction: label, confidence: successRate, successRate };
  }
}

async function main() {
  console.log(`\n=== Pattern Success Predictor ===`);
  console.log(`threshold=${THRESHOLD} top=${TOP}`);
  
  const patterns = Object.keys(stats);
  const predictions = [];
  
  for (const p of patterns) {
    const pred = await predictPatternSuccess(p, stats);
    predictions.push(pred);
  }
  
  // Ordenar por confidence × successRate
  predictions.sort((a, b) => (b.confidence * b.successRate) - (a.confidence * a.successRate));
  
  const recommended = predictions.filter(p => p.confidence >= THRESHOLD).slice(0, TOP);
  
  console.log(`\nPatterns recomendados (confidence ≥ ${THRESHOLD}):`);
  for (const p of recommended) {
    console.log(`  ${p.patternId}: pred=${p.prediction} conf=${p.confidence.toFixed(3)} successRate=${p.successRate.toFixed(3)}`);
  }
  
  if (recommended.length === 0) {
    console.log(`  (ningún pattern pasa el threshold)`);
  }
  
  // Guardar en reports
  const output = {
    recommended,
    all_predictions: predictions,
    schema: 'pattern-predictions/v1',
    updated_at: new Date().toISOString(),
  };
  
  const OUT_PATH = path.join(ROOT, 'reports', 'pattern-predictions.json');
  writeFileSync(OUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  console.log(`\nReporte guardado: ${OUT_PATH}`);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
