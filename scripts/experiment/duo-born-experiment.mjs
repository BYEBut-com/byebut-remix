#!/usr/bin/env node
/**
 * Experimento Duo Engine ↔ Regla de Born
 *
 * Corre las 8 variantes del dúo (baseline, fast_1round, strict_verifiers, etc.)
 * y registra los resultados para que el oráculo/predictor aprendan.
 *
 * Uso:
 *   node scripts/experiment/duo-born-experiment.mjs
 *
 * Requiere: rust-autonomous-sidecar :8084 corriendo (pm2 resurrect)
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const SIDECAR_URL = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const API_KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_AGENT_VC_INTERNAL || '';

const HEADERS = {
  'Content-Type': 'application/json',
  ...(API_KEY && { 'x-sidecar-key': API_KEY }),
};

const VARIANTS = [
  'baseline',
  'fast_1round',
  'strict_verifiers',
  'lenient_verifiers',
  'high_quality',
  'low_quality',
  'many_verifiers',
  'slow_latencies',
];

async function runDuoScenario(variant, seed = 42) {
  const body = {
    task_id: `duo-experiment-${variant}-${Date.now()}`,
    task_type: 'duo_sim_scenario',
    parameters: {
      preset: 'duo-sim',
      seed,
      consult_ensemble: true,
    },
  };

  const res = await signedFetch(`${SIDECAR_URL}/api/v1/subagents/execute`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const error = await res.text();
    throw new Error(`HTTP ${res.status}: ${error}`);
  }

  return res.json();
}

async function main() {
  console.log('=== Experimento Duo Engine ↔ Regla de Born ===');
  console.log(`Sidecar: ${SIDECAR_URL}`);
  console.log('');

  const results = [];
  const seed = 42;

  for (const variant of VARIANTS) {
    console.log(`Ejecutando variante: ${variant}...`);
    try {
      const result = await runDuoScenario(variant, seed);
      results.push({ variant, success: true, result, error: null });
      console.log(`  ✓ ${variant} - OK`);
    } catch (err) {
      results.push({ variant, success: false, result: null, error: err.message });
      console.log(`  ✗ ${variant} - ERROR: ${err.message}`);
    }
  }

  console.log('');
  console.log('=== Resumen ===');
  results.forEach(({ variant, success, result, error }) => {
    if (success) {
      const converged = result.result?.converged ?? false;
      const rounds = result.result?.rounds ?? 0;
      const verdict = result.result?.final_verdict ?? 'unknown';
      console.log(`${variant}: converged=${converged}, rounds=${rounds}, verdict=${verdict}`);
    } else {
      console.log(`${variant}: ERROR - ${error}`);
    }
  });

  // Guardar resultados
  const outputDir = join(process.cwd(), 'reports', 'duo-experiment');
  const outputPath = join(outputDir, `duo-born-experiment-${Date.now()}.json`);
  
  if (!existsSync(outputDir)) {
    // Crear directorio si no existe (simple fallback)
    try {
      require('fs').mkdirSync(outputDir, { recursive: true });
    } catch (e) {
      console.warn('No se pudo crear directorio reports/duo-experiment, guardando en raíz');
      const rootPath = join(process.cwd(), `duo-born-experiment-${Date.now()}.json`);
      writeFileSync(rootPath, JSON.stringify(results, null, 2));
      console.log(`Resultados guardados en: ${rootPath}`);
      return;
    }
  }

  writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`Resultados guardados en: ${outputPath}`);
}

main().catch(err => {
  console.error('Error fatal:', err);
  process.exit(1);
});
