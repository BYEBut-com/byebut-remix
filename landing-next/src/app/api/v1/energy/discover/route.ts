import { NextResponse } from 'next/server';

export async function GET() {
  // Mock data for energy discovery
  const discoveries = [
    {
      id: 'quantum-1',
      energy_type: 'Quantum',
      efficiency: 0.89,
      power_density: 2.5e12,
      cost_per_kwh: 0.012,
      environmental_impact: 0.05,
      confidence: 0.92,
      timestamp: new Date().toISOString(),
    },
    {
      id: 'fusion-1',
      energy_type: 'Fusion',
      efficiency: 0.75,
      power_density: 8.3e11,
      cost_per_kwh: 0.025,
      environmental_impact: 0.02,
      confidence: 0.85,
      timestamp: new Date().toISOString(),
    },
    {
      id: 'vacuum-1',
      energy_type: 'Vacuum',
      efficiency: 0.68,
      power_density: 1.2e11,
      cost_per_kwh: 0.018,
      environmental_impact: 0.01,
      confidence: 0.78,
      timestamp: new Date().toISOString(),
    },
  ];

  return NextResponse.json({
    success: true,
    discoveries,
  });
}
