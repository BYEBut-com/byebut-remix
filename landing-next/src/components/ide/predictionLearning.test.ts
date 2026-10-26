import { describe, expect, it } from 'vitest';

import { parsePredictionLearningSnapshot } from './predictionLearning';

describe('parsePredictionLearningSnapshot', () => {
  it('parses observed prediction feedback metrics', () => {
    const result = parsePredictionLearningSnapshot({
      accuracy_metrics: {
        prediction_accuracy_pct: 82.5,
        cost_estimate_accuracy_pct: 75,
        time_estimate_accuracy_pct: 90,
        impact_estimate_accuracy_pct: 80,
        confidence_calibration: 0.7,
        total_predictions_made: 20,
        total_predictions_executed: 12,
      },
      has_sufficient_data: true,
      last_updated: '2026-10-23T12:00:00.000Z',
    });

    expect(result.accuracyMetrics.prediction_accuracy_pct).toBe(82.5);
    expect(result.hasSufficientData).toBe(true);
  });

  it('rejects malformed or fabricated-range values instead of rendering them', () => {
    expect(() =>
      parsePredictionLearningSnapshot({
        accuracy_metrics: {
          prediction_accuracy_pct: 140,
          cost_estimate_accuracy_pct: 0,
          time_estimate_accuracy_pct: 0,
          impact_estimate_accuracy_pct: 0,
          confidence_calibration: 0,
          total_predictions_made: 0,
          total_predictions_executed: 0,
        },
        has_sufficient_data: true,
        last_updated: '2026-10-23T12:00:00.000Z',
      })
    ).toThrow('fuera de rango');
  });

  it('handles null overall_accuracy when has_sufficient_data is false and parses domain metrics', () => {
    const result = parsePredictionLearningSnapshot({
      overall_accuracy: null,
      has_sufficient_data: false,
      total_sample_count: 2,
      domains: [
        {
          domain: 'security',
          samples: 2,
          avg_accuracy: 0.85,
          avg_error: 0.15,
        },
      ],
      feedback_history_size: 2,
      last_updated: '2026-10-25T06:00:00.000Z',
    });

    expect(result.overall_accuracy).toBeNull();
    expect(result.has_sufficient_data).toBe(false);
    expect(result.hasSufficientData).toBe(false);
    expect(result.total_sample_count).toBe(2);
    expect(result.domains).toHaveLength(1);
    expect(result.domains[0]?.domain).toBe('security');
    expect(result.domains[0]?.samples).toBe(2);
    expect(result.accuracyMetrics.prediction_accuracy_pct).toBeNull();
  });
});

