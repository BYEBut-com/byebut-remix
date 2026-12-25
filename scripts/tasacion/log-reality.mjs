#!/usr/bin/env node
/**
 * log-reality.mjs — Helper para registrar eventos de realidad
 *
 * Uso interactivo:
 *   node scripts/tasacion/log-reality.mjs
 *
 * Uso directo (CI/hooks):
 *   node scripts/tasacion/log-reality.mjs --domain=valuation \
 *     --observed='{"arr_usd":1200}' \
 *     --evidence="billing_ledger commit abc123" \
 *     --prediction-id="uuid-de-prediccion"
 *
 * Ejemplos de eventos típicos:
 * 1. Revenue real medido:
 *    --domain=valuation --observed='{"arr_usd":1200}' --evidence="billing_ledger verified"
 *
 * 2. Deuda técnica resuelta:
 *    --domain=debt --observed='{"diana_score":85,"markers_resolved":50}' --evidence="PR #123 merged"
 *
 * 3. Claim verificado:
 *    --domain=claims --observed='{"patent_filed":true}' --evidence="USPTO filing 17/123,456"
 *
 * 4. Vertical lanzado a producción:
 *    --domain=verticals --observed='{"vertical":"schools","readiness":"production"}' --evidence="deploy tag v1.2.0"
 */

import { logRealityEvent } from './calibrate.mjs';
import readline from 'node:readline';

const args = process.argv.slice(2);

// Parse argumentos
const getArg = (name) => {
  const arg = args.find((a) => a.startsWith(`--${name}=`));
  return arg ? arg.split('=')[1] : null;
};

const domain = getArg('domain');
const observedStr = getArg('observed');
const evidence = getArg('evidence');
const predictionId = getArg('prediction-id');
const gitSha = getArg('git-sha');

if (domain && observedStr && evidence) {
  // Modo directo (no interactivo)
  const observed = JSON.parse(observedStr);
  const event = logRealityEvent({
    domain,
    observed,
    evidence,
    prediction_id: predictionId ?? null,
    git_sha: gitSha ?? null,
    verified_by: 'cli',
  });

  console.log('✓ Reality event logged:');
  console.log(JSON.stringify(event, null, 2));
  process.exit(0);
}

// ─── Modo interactivo ────────────────────────────────────────────────────────

console.log(`
╔═══════════════════════════════════════════════════════════════╗
║  REGISTRAR EVENTO DE REALIDAD                                 ║
╚═══════════════════════════════════════════════════════════════╝

Esto registra un evento verificado que se puede emparejar con
una predicción previa para calcular accuracy del agente tasador.
`);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

(async () => {
  try {
    console.log('Dominios disponibles:');
    console.log('  1) valuation    — valuación total del repo (piso, seed, ARR)');
    console.log('  2) debt         — deuda técnica y riesgo');
    console.log('  3) claims       — verificación de claims en docs');
    console.log('  4) verticals    — readiness de verticales');
    console.log('  5) wedge        — un wedge específico (factcheck, tasacion-api, etc.)');
    console.log('');

    const domainChoice = await ask('Domain (1-5): ');
    const domainMap = {
      '1': 'valuation',
      '2': 'debt',
      '3': 'claims',
      '4': 'verticals',
      '5': 'wedge',
    };
    const selectedDomain = domainMap[domainChoice] || 'valuation';

    console.log(`\nDomain seleccionado: ${selectedDomain}`);
    console.log('');

    // Pedir métricas observadas según el domain
    let observed = {};

    if (selectedDomain === 'valuation') {
      console.log('Ingresá las métricas observadas (dejá vacío para omitir):');
      const arrStr = await ask('  ARR real medido (USD): ');
      const pisoStr = await ask('  Piso (costo replicación, USD): ');
      const seedStr = await ask('  Seed scenario (USD): ');

      if (arrStr) observed.arr_usd = Number(arrStr);
      if (pisoStr) observed.piso_usd = Number(pisoStr);
      if (seedStr) observed.seed_scenario_usd = Number(seedStr);
    } else if (selectedDomain === 'debt') {
      const dianaStr = await ask('  DIANA score actual: ');
      const markersStr = await ask('  TODO/FIXME markers resueltos: ');

      if (dianaStr) observed.diana_score = Number(dianaStr);
      if (markersStr) observed.markers_resolved = Number(markersStr);
    } else if (selectedDomain === 'claims') {
      const patentStr = await ask('  Patent filed? (y/n): ');
      const accuracyStr = await ask('  Accuracy medido (%): ');

      if (patentStr === 'y') observed.patent_filed = true;
      if (accuracyStr) observed.accuracy_pct = Number(accuracyStr);
    } else if (selectedDomain === 'verticals') {
      const vertical = await ask('  Vertical name (family, schools, etc.): ');
      const readiness = await ask('  Readiness (concept/prototype/alpha/beta/production): ');

      observed.vertical = vertical;
      observed.readiness = readiness;
    } else if (selectedDomain === 'wedge') {
      const wedgeName = await ask('  Wedge name (factcheck-api, motor-tasacion-api, etc.): ');
      const statusStr = await ask('  Status (candidate/live/blocked): ');
      const revenueStr = await ask('  Revenue real (USD, opcional): ');

      observed.wedge = wedgeName;
      observed.status = statusStr;
      if (revenueStr) observed.revenue_usd = Number(revenueStr);
    }

    console.log('');
    const evidenceInput = await ask('Evidencia verificable (commit SHA, billing record, deploy tag, etc.): ');
    const predIdInput = await ask('Prediction ID (opcional, para emparejar con predicción previa): ');

    // Registrar evento
    const event = logRealityEvent({
      domain: selectedDomain,
      observed,
      evidence: evidenceInput,
      prediction_id: predIdInput || null,
      verified_by: 'manual',
    });

    console.log('');
    console.log('✓ Reality event logged:');
    console.log(JSON.stringify(event, null, 2));
    console.log('');
    console.log('Para ver calibración:');
    console.log('  npm run tasacion:calibrate');
    console.log('');

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    rl.close();
  }
})();
