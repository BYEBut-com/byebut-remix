#!/usr/bin/env node
/**
 * Smoke test del pipeline híbrido de predicción (Fases 1-4).
 *
 * Ejercita en vivo contra rust-prediction-sidecar (:8087 por defecto):
 *   1. GET  /api/v1/predictions/ml/status          — modelos ML cargados
 *   2. POST /api/v1/predictions/ensemble/predict   — backends + fusión
 *   3. POST /api/v1/predictions/learning/feedback-scalar — feedback con features
 *   4. GET  /api/v1/predictions/ensemble/weights   — pesos Hedge por dominio
 *   5. GET  /api/v1/predictions/ensemble/drift     — reporte de drift
 *   6. GET  /api/v1/predictions/learning/export-dataset — dataset ML
 *
 * Uso:
 *   node scripts/smoke-ensemble.mjs [--url http://localhost:8087] [--records 30]
 *
 * --records N: cuántos feedbacks sintéticos mandar (default 30). Con N>=25
 * el scheduler (si está corriendo) podría disparar un retrain; el endpoint
 * /ml/retrain se puede llamar aparte.
 *
 * Requiere el sidecar corriendo. Exit code 0 si todos los checks pasan.
 */

const args = process.argv.slice(2);
const urlIdx = args.indexOf('--url');
const BASE = urlIdx >= 0 ? args[urlIdx + 1] : (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://localhost:8087');
const recIdx = args.indexOf('--records');
const N_RECORDS = recIdx >= 0 ? parseInt(args[recIdx + 1], 10) : 30;

let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
};

async function j(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
}

async function main() {
  console.log(`Smoke test ensemble híbrido → ${BASE}\n`);

  // 0. Health
  try {
    const health = await j('GET', '/health');
    ok('sidecar responde', health.status === 200, `HTTP ${health.status}`);
  } catch (e) {
    console.error(`❌ sidecar no responde en ${BASE}: ${e.message}`);
    console.error('   Levantalo con: cargo run -p rust-prediction-sidecar  (o start-all-sidecars.ps1)');
    process.exit(1);
  }

  // 1. ML status
  const ml = await j('GET', '/api/v1/predictions/ml/status');
  ok('GET /ml/status', ml.status === 200 && ml.json.status === 'ok',
    `${Object.keys(ml.json.models || {}).length} modelos`);

  // 2. Ensemble predict (features canónicas)
  const features = { complexity: 0.7, priority: 0.8, risk: 0.3, market_score: 0.6 };
  const pred = await j('POST', '/api/v1/predictions/ensemble/predict', {
    domain: 'Technology',
    features,
    timestamp: new Date().toISOString(),
  });
  const fused = pred.json.fused || {};
  if (pred.json.status === 'no_backends') {
    // Cold-start honesto: ml_v1 necesita ≥100 samples/dominio con features.
    ok('POST /ensemble/predict', true, 'cold-start (no_backends) — esperado hasta que ml_v1 tenga datos');
  } else {
    ok('POST /ensemble/predict', pred.status === 200 && fused.weights_used,
      `impact=${fused.predicted_impact?.toFixed?.(3)} members=${pred.json.members?.length}`);
  }

  // 3. Feedbacks sintéticos con method_id + features + metadata
  let feedbackOk = 0;
  for (let i = 0; i < N_RECORDS; i++) {
    // "realidad" = predicción ± ruido determinista → error realista no trivial
    const actual = 0.72 + ((i % 7) - 3) * 0.03;
    const fb = await j('POST', '/api/v1/predictions/learning/feedback-scalar', {
      prediction_id: null,
      domain: 'Technology',
      predicted_value: fused.predicted_impact ?? 0.7,
      actual_value: actual,
      confidence_pct: 75,
      was_successful: Math.abs(actual - (fused.predicted_impact ?? 0.7)) < 0.15,
      method_id: 'ensemble',
      // smoke_test=1.0 marca el record como sintético: el learning
      // engine lo acepta (200) pero NO lo ingiere — no contamina
      // métricas, pesos Hedge ni strategies.json.
      features: { ...features, smoke_test: 1.0 },
      metadata: { complexity: features.complexity, priority: features.priority, smoke_test: true },
    });
    if (fb.status === 200) feedbackOk++;
  }
  ok(`POST /learning/feedback-scalar ×${N_RECORDS}`, feedbackOk === N_RECORDS, `${feedbackOk}/${N_RECORDS}`);

  // 3b. Feedbacks COMPLETOS con ensemble_members — ejercitan Hedge weights,
  //     residuos (intervalos) y drift. "good" predice exacto, "bad" erra.
  let memberOk = 0;
  for (let i = 0; i < N_RECORDS; i++) {
    const actualImpact = 0.70 + ((i % 5) - 2) * 0.02;
    const fb = await j('POST', '/api/v1/predictions/learning/feedback', {
      prediction_id: crypto.randomUUID(),
      domain: 'Technology',
      predicted_impact: actualImpact,
      actual_impact: actualImpact,
      predicted_cost: 100,
      actual_cost: 100,
      predicted_time_hours: 5,
      actual_time_hours: 5,
      confidence_pct: 80,
      was_successful: true,
      executed_at: new Date().toISOString(),
      method_id: 'ensemble',
      features: { ...features, smoke_test: 1.0 },
      ensemble_members: [
        { method_id: 'smoke_good', predicted_impact: actualImpact, predicted_cost: 100, predicted_time_hours: 5, confidence: 0.9 },
        { method_id: 'smoke_bad', predicted_impact: actualImpact + 0.4, predicted_cost: 300, predicted_time_hours: 12, confidence: 0.4 },
      ],
    });
    if (fb.status === 200) memberOk++;
  }
  ok(`POST /learning/feedback (ensemble) ×${N_RECORDS}`, memberOk === N_RECORDS, `${memberOk}/${N_RECORDS}`);

  // 4. Ensemble weights — smoke_good debería dominar sobre smoke_bad
  const w = await j('GET', '/api/v1/predictions/ensemble/weights');
  const techWeights = w.json.weights_by_domain?.Technology || {};
  ok('GET /ensemble/weights', w.status === 200 && Object.keys(techWeights).length > 0,
    JSON.stringify(techWeights).slice(0, 120));
  if (techWeights.smoke_good && techWeights.smoke_bad) {
    ok('Hedge premia al mejor método', techWeights.smoke_good > techWeights.smoke_bad,
      `good=${techWeights.smoke_good.toFixed(3)} bad=${techWeights.smoke_bad.toFixed(3)}`);
  }

  // 4b. /ensemble/fuse — la fusión debe traer weights_used + intervalos
  //     (los residuos "ensemble" ya tienen ≥20 muestras tras los feedbacks).
  const fuseRes = await j('POST', '/api/v1/predictions/ensemble/fuse', {
    domain: 'Technology',
    members: [
      { method_id: 'smoke_good', predicted_impact: 0.7, predicted_cost: 100, predicted_time_hours: 5, confidence: 0.9 },
      { method_id: 'smoke_bad', predicted_impact: 1.1, predicted_cost: 300, predicted_time_hours: 12, confidence: 0.4 },
    ],
  });
  const f = fuseRes.json.fused || fuseRes.json;
  ok('POST /ensemble/fuse', fuseRes.status === 200 && f.weights_used,
    `impact=${f.predicted_impact?.toFixed?.(3)} contradictory=${f.contradictory}`);
  ok('/ensemble/fuse intervalos calibrados', !!(f.intervals && (f.intervals.impact || f.intervals.cost || f.intervals.time_hours)),
    f.intervals ? `p80_impact=${f.intervals.impact?.p80?.toFixed?.(3) ?? 'n/a'}` : 'sin intervalos (<20 residuos)');

  // 5. Drift report
  const d = await j('GET', '/api/v1/predictions/ensemble/drift');
  ok('GET /ensemble/drift', d.status === 200 && Array.isArray(d.json.drift),
    `${d.json.drift?.length ?? 0} claves con drift stats`);

  // 6. Dataset export — verificar que los records nuevos tienen features
  const ds = await j('GET', '/api/v1/predictions/learning/export-dataset?domain=Technology&limit=5');
  const rows = ds.json.dataset || ds.json.rows || ds.json;
  const withFeatures = Array.isArray(rows) ? rows.filter(r => r.features && Object.keys(r.features).length > 0).length : -1;
  ok('GET /learning/export-dataset', ds.status === 200,
    Array.isArray(rows) ? `${rows.length} filas, ${withFeatures} con features` : 'formato inesperado');

  console.log(`\n${failures === 0 ? '🎉 Smoke test OK' : `⚠️  ${failures} check(s) fallaron`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
