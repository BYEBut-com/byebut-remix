import { NextResponse } from 'next/server';

export async function GET() {
  // Mock domain metrics
  return NextResponse.json({
    domains: {
      'user-behavior': {
        prediction_accuracy_pct: 82.3,
        cost_estimate_accuracy_pct: 75.1,
        time_estimate_accuracy_pct: 79.8,
        impact_estimate_accuracy_pct: 73.2,
        confidence_calibration: 0.79,
        total_predictions_made: 45,
        total_predictions_executed: 42,
      },
      'device-optimization': {
        prediction_accuracy_pct: 88.1,
        cost_estimate_accuracy_pct: 81.5,
        time_estimate_accuracy_pct: 85.2,
        impact_estimate_accuracy_pct: 79.8,
        confidence_calibration: 0.85,
        total_predictions_made: 38,
        total_predictions_executed: 36,
      },
      'energy-sustainability': {
        prediction_accuracy_pct: 76.4,
        cost_estimate_accuracy_pct: 70.2,
        time_estimate_accuracy_pct: 73.9,
        impact_estimate_accuracy_pct: 68.5,
        confidence_calibration: 0.74,
        total_predictions_made: 32,
        total_predictions_executed: 30,
      },
    },
    total_domains: 3,
    last_updated: new Date().toISOString(),
  });
}
