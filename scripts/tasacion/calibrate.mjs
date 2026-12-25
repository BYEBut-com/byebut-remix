#!/usr/bin/env node
/**
 * calibrate.mjs — Sistema de Calibración del Agente Tasador
 *
 * FASE 2: Feedback loop — predicciones vs realidad, reajuste de scores
 *
 * Funciones:
 * 1. logPrediction(prediction) — registra una predicción nueva
 * 2. logRealityEvent(event) — registra un evento real verificado
 * 3. calculateDeviation() — compara predicciones pasadas vs eventos reales
 * 4. recalibrateSensors() — ajusta scores de S13-S15 según track record
 * 5. getCalibrationReport() — reporte de accuracy por dominio
 *
 * Storage:
 * - .agents/data/tasacion/predictions.jsonl — append-only log de predicciones
 * - .agents/data/tasacion/reality-events.jsonl — append-only log de eventos reales
 * - .agents/data/tasacion/calibration-state.json — estado actual de calibración
 *
 * Uso:
 * - Import desde collect.mjs para loguear cada run
 * - Ejecutar standalone: node scripts/tasacion/calibrate.mjs --report
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SCAN_ROOT = process.env.SCAN_ROOT || path.resolve(process.cwd());
const TASACION_DIR = path.join(SCAN_ROOT, '.agents', 'data', 'tasacion');
const PREDICTIONS_LOG = path.join(TASACION_DIR, 'predictions.jsonl');
const REALITY_LOG = path.join(TASACION_DIR, 'reality-events.jsonl');
const CALIBRATION_STATE = path.join(TASACION_DIR, 'calibration-state.json');

// Asegurar que el directorio existe
if (!fs.existsSync(TASACION_DIR)) {
  fs.mkdirSync(TASACION_DIR, { recursive: true });
}

/**
 * 1. Loguear una predicción nueva
 *
 * @param {Object} prediction
 * @param {string} prediction.domain - valuation|debt|claims|verticals|wedge
 * @param {Object} prediction.predicted - los valores predichos
 * @param {number} prediction.confidence_pct - confianza 0-100
 * @param {string} prediction.method - ground-truth-engine|diana|claims-audit|verticals-readiness
 * @param {string} [prediction.snapshot_id] - ID del snapshot de ground-truth
 * @param {Object} [prediction.inputs] - inputs que generaron la predicción
 * @returns {Object} prediction con id y timestamp
 */
export function logPrediction(prediction) {
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  
  // Hash de inputs para detectar si la predicción cambió por inputs distintos
  const inputs_hash = prediction.inputs
    ? crypto.createHash('sha256').update(JSON.stringify(prediction.inputs)).digest('hex').slice(0, 16)
    : null;

  const entry = {
    prediction_id: id,
    timestamp,
    domain: prediction.domain,
    predicted: prediction.predicted,
    confidence_pct: prediction.confidence_pct ?? 50,
    method: prediction.method,
    snapshot_id: prediction.snapshot_id ?? null,
    inputs_hash,
    source: prediction.source ?? 'unknown',
    git_sha: prediction.git_sha ?? null,
  };

  // Append al log
  fs.appendFileSync(PREDICTIONS_LOG, JSON.stringify(entry) + '\n');

  return entry;
}

/**
 * 2. Loguear un evento de realidad verificado
 *
 * @param {Object} event
 * @param {string} event.domain - valuation|debt|claims|verticals|wedge
 * @param {Object} event.observed - los valores reales observados
 * @param {string} event.evidence - evidencia verificable (commit, endpoint, billing record, etc.)
 * @param {string} [event.prediction_id] - ID de la predicción que se cumplió (si aplica)
 * @returns {Object} event con id y timestamp
 */
export function logRealityEvent(event) {
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();

  const entry = {
    event_id: id,
    timestamp,
    domain: event.domain,
    observed: event.observed,
    evidence: event.evidence,
    prediction_id: event.prediction_id ?? null,
    verified_by: event.verified_by ?? 'manual',
    git_sha: event.git_sha ?? null,
  };

  // Append al log
  fs.appendFileSync(REALITY_LOG, JSON.stringify(entry) + '\n');

  return entry;
}

/**
 * 3. Calcular desviación entre predicciones y realidad
 *
 * Para cada predicción que tiene un evento de realidad posterior:
 * - Calcular error absoluto y relativo
 * - Actualizar calibration state con track record
 *
 * @returns {Object} deviations con breakdown por domain/method
 */
export function calculateDeviation() {
  if (!fs.existsSync(PREDICTIONS_LOG) || !fs.existsSync(REALITY_LOG)) {
    return { status: 'no_data', predictions: 0, events: 0, matched: 0 };
  }

  const predictions = fs.readFileSync(PREDICTIONS_LOG, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  const events = fs.readFileSync(REALITY_LOG, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  const matched = [];

  // Emparejar predicciones con eventos reales
  for (const pred of predictions) {
    // Buscar evento con mismo prediction_id (match explícito)
    let event = events.find((e) => e.prediction_id === pred.prediction_id);

    // Si no hay match explícito, buscar por domain + timestamp posterior
    if (!event) {
      const predTime = new Date(pred.timestamp).getTime();
      event = events.find((e) => 
        e.domain === pred.domain && 
        new Date(e.timestamp).getTime() > predTime
      );
    }

    if (event) {
      const deviation = computeDeviation(pred, event);
      matched.push({ prediction: pred, event, deviation });
    }
  }

  // Agrupar por domain y method
  const byDomain = {};
  const byMethod = {};

  for (const m of matched) {
    const domain = m.prediction.domain;
    const method = m.prediction.method;

    if (!byDomain[domain]) byDomain[domain] = [];
    if (!byMethod[method]) byMethod[method] = [];

    byDomain[domain].push(m.deviation);
    byMethod[method].push(m.deviation);
  }

  // Calcular accuracy promedio
  const domainStats = {};
  for (const [domain, devs] of Object.entries(byDomain)) {
    domainStats[domain] = {
      count: devs.length,
      avg_error_pct: devs.reduce((sum, d) => sum + d.error_pct, 0) / devs.length,
      accuracy_pct: 100 - (devs.reduce((sum, d) => sum + d.error_pct, 0) / devs.length),
    };
  }

  const methodStats = {};
  for (const [method, devs] of Object.entries(byMethod)) {
    methodStats[method] = {
      count: devs.length,
      avg_error_pct: devs.reduce((sum, d) => sum + d.error_pct, 0) / devs.length,
      accuracy_pct: 100 - (devs.reduce((sum, d) => sum + d.error_pct, 0) / devs.length),
    };
  }

  return {
    status: 'computed',
    predictions: predictions.length,
    events: events.length,
    matched: matched.length,
    by_domain: domainStats,
    by_method: methodStats,
    matched_samples: matched.slice(0, 10), // primeros 10 para inspección
  };
}

/**
 * Computar desviación entre una predicción y un evento real
 */
function computeDeviation(prediction, event) {
  const pred = prediction.predicted;
  const obs = event.observed;

  // Calcular error para cada métrica numérica
  const errors = {};
  for (const key of Object.keys(pred)) {
    if (typeof pred[key] === 'number' && typeof obs[key] === 'number') {
      const error_abs = Math.abs(pred[key] - obs[key]);
      const error_pct = obs[key] !== 0 ? (error_abs / obs[key]) * 100 : 100;
      errors[key] = { pred: pred[key], obs: obs[key], error_abs, error_pct };
    }
  }

  // Error promedio de todas las métricas
  const errorValues = Object.values(errors).map((e) => e.error_pct);
  const avg_error_pct = errorValues.length > 0
    ? errorValues.reduce((sum, e) => sum + e, 0) / errorValues.length
    : 0;

  return {
    prediction_id: prediction.prediction_id,
    event_id: event.event_id,
    domain: prediction.domain,
    method: prediction.method,
    errors,
    avg_error_pct,
    error_pct: avg_error_pct, // alias para compatibilidad
  };
}

/**
 * 4. Recalibrar sensores según track record
 *
 * Ajusta los scores de S13-S15 según qué tan precisos fueron en el pasado:
 * - Si un sensor predijo bien → aumentar confianza
 * - Si un sensor erró mucho → bajar confianza
 *
 * @returns {Object} nuevo calibration state
 */
export function recalibrateSensors() {
  const deviation = calculateDeviation();

  if (deviation.status === 'no_data' || deviation.matched === 0) {
    return {
      status: 'no_calibration',
      reason: 'sin predicciones matched con eventos reales',
      updated_at: new Date().toISOString(),
    };
  }

  // Estado de calibración actual (si existe)
  let state = { sensors: {}, updated_at: null };
  if (fs.existsSync(CALIBRATION_STATE)) {
    state = JSON.parse(fs.readFileSync(CALIBRATION_STATE, 'utf8'));
  }

  // Actualizar confianza por método (sensor)
  for (const [method, stats] of Object.entries(deviation.by_method)) {
    if (!state.sensors[method]) {
      state.sensors[method] = {
        confidence_pct: 50, // default
        track_record: { predictions: 0, avg_error_pct: 0 },
      };
    }

    const sensor = state.sensors[method];
    sensor.track_record = {
      predictions: stats.count,
      avg_error_pct: stats.avg_error_pct,
      accuracy_pct: stats.accuracy_pct,
    };

    // Ajustar confianza: accuracy_pct se convierte directamente en confidence_pct
    // (clamp entre 10% y 95% para evitar extremos)
    sensor.confidence_pct = Math.max(10, Math.min(95, stats.accuracy_pct));
  }

  state.updated_at = new Date().toISOString();
  state.deviation_summary = {
    total_matched: deviation.matched,
    by_domain: deviation.by_domain,
    by_method: deviation.by_method,
  };

  // Guardar estado actualizado
  fs.writeFileSync(CALIBRATION_STATE, JSON.stringify(state, null, 2));

  return state;
}

/**
 * 5. Obtener reporte de calibración
 *
 * @returns {Object} reporte con accuracy por dominio/método + recomendaciones
 */
export function getCalibrationReport() {
  const deviation = calculateDeviation();

  if (deviation.status === 'no_data') {
    return {
      status: 'no_data',
      message: 'Sin predicciones ni eventos reales registrados',
      recommendations: ['Correr ground-truth collection para generar primera predicción'],
    };
  }

  const state = fs.existsSync(CALIBRATION_STATE)
    ? JSON.parse(fs.readFileSync(CALIBRATION_STATE, 'utf8'))
    : null;

  const recommendations = [];

  // Generar recomendaciones según accuracy
  for (const [method, stats] of Object.entries(deviation.by_method)) {
    if (stats.accuracy_pct < 50) {
      recommendations.push(
        `${method}: accuracy baja (${stats.accuracy_pct.toFixed(1)}%) — revisar inputs o método`
      );
    } else if (stats.accuracy_pct > 80) {
      recommendations.push(
        `${method}: accuracy alta (${stats.accuracy_pct.toFixed(1)}%) — confiable para decisiones`
      );
    }
  }

  if (deviation.matched < 5) {
    recommendations.push(
      'Pocos eventos reales registrados — aumentar logging de reality events para mejor calibración'
    );
  }

  return {
    status: 'computed',
    summary: {
      predictions: deviation.predictions,
      events: deviation.events,
      matched: deviation.matched,
      match_rate_pct: ((deviation.matched / deviation.predictions) * 100).toFixed(1),
    },
    by_domain: deviation.by_domain,
    by_method: deviation.by_method,
    calibration_state: state,
    recommendations,
    generated_at: new Date().toISOString(),
  };
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

if (import.meta.url.startsWith('file:')) {
  const scriptPath = process.argv[1].replace(/\\/g, '/');
  const moduleUrl = import.meta.url.replace(/^file:\/\/\//, '');

  if (scriptPath.endsWith('calibrate.mjs') || moduleUrl.endsWith('calibrate.mjs')) {
    const args = process.argv.slice(2);

    if (args.includes('--report')) {
      const report = getCalibrationReport();
      console.log(JSON.stringify(report, null, 2));
    } else if (args.includes('--recalibrate')) {
      const state = recalibrateSensors();
      console.log(JSON.stringify(state, null, 2));
    } else if (args.includes('--deviation')) {
      const deviation = calculateDeviation();
      console.log(JSON.stringify(deviation, null, 2));
    } else {
      console.log(`
Uso:
  node scripts/tasacion/calibrate.mjs --report       # Reporte de accuracy
  node scripts/tasacion/calibrate.mjs --recalibrate  # Recalibrar sensores
  node scripts/tasacion/calibrate.mjs --deviation    # Calcular desviaciones
      `.trim());
    }
  }
}
