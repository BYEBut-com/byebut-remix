import { NextResponse } from 'next/server';

export async function GET() {
  // Mock thresholds
  return NextResponse.json({
    thresholds: {
      confidence_adjustment_factor: 1.05,
      impact_weight_adjustment: 0.98,
      risk_weight_adjustment: 1.02,
      effort_weight_adjustment: 0.95,
      last_updated: new Date().toISOString(),
    },
    can_auto_tune: true,
  });
}
