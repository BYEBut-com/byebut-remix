import { NextResponse } from 'next/server';

export async function GET() {
  // Mock prediction metrics
  return NextResponse.json({
    accuracy_metrics: {
      prediction_accuracy_pct: 85.5,
      cost_estimate_accuracy_pct: 78.2,
      time_estimate_accuracy_pct: 82.1,
      impact_estimate_accuracy_pct: 75.8,
      confidence_calibration: 0.82,
      total_predictions_made: 150,
      total_predictions_executed: 142,
    },
    has_sufficient_data: true,
    last_updated: new Date().toISOString(),
  });
}
