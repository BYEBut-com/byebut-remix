import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Llamar al Go Backend para generar créditos de carbono
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/carbon/credits/generate`,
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
      throw new Error('Error generating carbon credits from Go Backend');
    }

    const data = await response.json();
    return NextResponse.json(data);

  } catch (error) {
    console.error('Error in carbon credits generate API:', error);
    return NextResponse.json(
      { error: 'Failed to generate carbon credits' },
      { status: 500 }
    );
  }
}