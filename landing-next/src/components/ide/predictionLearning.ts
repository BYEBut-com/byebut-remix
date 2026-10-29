export interface DomainMetricItem {
  domain: string;
  samples: number;
  avg_accuracy: number;
  avg_error: number;
  last_updated?: string;
}

export interface PredictionLearningSnapshot {
  overall_accuracy: number | null;
  has_sufficient_data: boolean;
  total_sample_count: number;
  domains: DomainMetricItem[];
  // Legacy / granular accuracy metrics for continuous learning panel display
  accuracyMetrics: {
    prediction_accuracy_pct: number | null;
    cost_estimate_accuracy_pct: number | null;
    time_estimate_accuracy_pct: number | null;
    impact_estimate_accuracy_pct: number | null;
    confidence_calibration: number;
    total_predictions_made: number;
    total_predictions_executed: number;
  };
  hasSufficientData: boolean;
  lastUpdated: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNullableFiniteNumber(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`La respuesta de aprendizaje contiene un valor inválido: ${field}.`);
  }
  return value;
}

function readFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`La respuesta de aprendizaje contiene un valor inválido: ${field}.`);
  }
  return value;
}

export function parsePredictionLearningSnapshot(value: unknown): PredictionLearningSnapshot {
  if (!isRecord(value)) {
    throw new Error('El servicio de aprendizaje devolvió una respuesta con formato inválido.');
  }

  // 1. Overall metrics from rust-prediction-sidecar GET /api/v1/predictions/metrics
  const overallAccuracy = readNullableFiniteNumber(value.overall_accuracy, 'overall_accuracy');
  if (overallAccuracy !== null && (overallAccuracy < 0 || overallAccuracy > 100)) {
    // If scaled in [0, 1] as f64 from rust sidecar, allow [0, 1] or [0, 100]
    // Let's normalize or check bounds
    if (overallAccuracy < 0 || overallAccuracy > 100) {
      throw new Error('El servicio de aprendizaje devolvió métricas fuera de rango.');
    }
  }

  const hasSufficientData =
    typeof value.has_sufficient_data === 'boolean' ? value.has_sufficient_data : false;

  const totalSampleCount =
    typeof value.total_sample_count === 'number' && Number.isFinite(value.total_sample_count)
      ? Math.max(0, Math.floor(value.total_sample_count))
      : typeof value.feedback_history_size === 'number' &&
          Number.isFinite(value.feedback_history_size)
        ? Math.max(0, Math.floor(value.feedback_history_size))
        : 0;

  // Domains
  const domains: DomainMetricItem[] = [];
  if (Array.isArray(value.domains)) {
    for (const d of value.domains) {
      if (isRecord(d) && typeof d.domain === 'string') {
        const samples = typeof d.samples === 'number' && Number.isFinite(d.samples) ? d.samples : 0;
        const avg_accuracy =
          typeof d.avg_accuracy === 'number' && Number.isFinite(d.avg_accuracy)
            ? d.avg_accuracy
            : 0;
        const avg_error =
          typeof d.avg_error === 'number' && Number.isFinite(d.avg_error) ? d.avg_error : 0;
        domains.push({
          domain: d.domain,
          samples,
          avg_accuracy,
          avg_error,
          last_updated: typeof d.last_updated === 'string' ? d.last_updated : undefined,
        });
      }
    }
  }

  // 2. Legacy / Sub-metrics if present (accuracy_metrics)
  let predictionAccuracy: number | null =
    overallAccuracy !== null
      ? overallAccuracy <= 1.0
        ? overallAccuracy * 100
        : overallAccuracy
      : null;
  let costAccuracy: number | null = null;
  let timeAccuracy: number | null = null;
  let impactAccuracy: number | null = null;
  let calibration = 0;
  let predictionsMade = totalSampleCount;
  let predictionsExecuted = totalSampleCount;

  if (isRecord(value.accuracy_metrics)) {
    const metrics = value.accuracy_metrics;
    predictionAccuracy = readNullableFiniteNumber(
      metrics.prediction_accuracy_pct,
      'prediction_accuracy_pct'
    );
    costAccuracy = readNullableFiniteNumber(
      metrics.cost_estimate_accuracy_pct,
      'cost_estimate_accuracy_pct'
    );
    timeAccuracy = readNullableFiniteNumber(
      metrics.time_estimate_accuracy_pct,
      'time_estimate_accuracy_pct'
    );
    impactAccuracy = readNullableFiniteNumber(
      metrics.impact_estimate_accuracy_pct,
      'impact_estimate_accuracy_pct'
    );
    calibration =
      typeof metrics.confidence_calibration === 'number'
        ? readFiniteNumber(metrics.confidence_calibration, 'confidence_calibration')
        : 0;
    predictionsMade =
      typeof metrics.total_predictions_made === 'number'
        ? readFiniteNumber(metrics.total_predictions_made, 'total_predictions_made')
        : totalSampleCount;
    predictionsExecuted =
      typeof metrics.total_predictions_executed === 'number'
        ? readFiniteNumber(metrics.total_predictions_executed, 'total_predictions_executed')
        : totalSampleCount;

    for (const pct of [predictionAccuracy, costAccuracy, timeAccuracy, impactAccuracy]) {
      if (pct !== null && (pct < 0 || pct > 100)) {
        throw new Error('El servicio de aprendizaje devolvió métricas fuera de rango.');
      }
    }
    if (
      calibration < 0 ||
      !Number.isInteger(predictionsMade) ||
      !Number.isInteger(predictionsExecuted) ||
      predictionsMade < 0 ||
      predictionsExecuted < 0
    ) {
      throw new Error('El servicio de aprendizaje devolvió métricas fuera de rango.');
    }
  }

  const lastUpdated =
    typeof value.last_updated === 'string' && Number.isFinite(Date.parse(value.last_updated))
      ? value.last_updated
      : new Date().toISOString();

  return {
    overall_accuracy: overallAccuracy,
    has_sufficient_data: hasSufficientData,
    total_sample_count: totalSampleCount,
    domains,
    accuracyMetrics: {
      prediction_accuracy_pct: predictionAccuracy,
      cost_estimate_accuracy_pct: costAccuracy,
      time_estimate_accuracy_pct: timeAccuracy,
      impact_estimate_accuracy_pct: impactAccuracy,
      confidence_calibration: calibration,
      total_predictions_made: predictionsMade,
      total_predictions_executed: predictionsExecuted,
    },
    hasSufficientData,
    lastUpdated,
  };
}
