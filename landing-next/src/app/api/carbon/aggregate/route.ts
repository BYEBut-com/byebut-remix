import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Llamar al Go Backend para agregar métricas
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/carbon/aggregate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      throw new Error('Error aggregating carbon metrics from Go Backend');
    }

    const data = await response.json();
    return NextResponse.json(data);

  } catch (error) {
    console.error('Error in carbon aggregate API:', error);
    return NextResponse.json(
      { error: 'Failed to aggregate carbon metrics' },
      { status: 500 }
    );
  }
}