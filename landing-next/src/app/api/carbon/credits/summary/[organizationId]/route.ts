import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const { organizationId } = await params;

    // Llamar al Go Backend para obtener resumen de créditos
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/carbon/credits/summary/${organizationId}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      throw new Error('Error fetching carbon credits summary from Go Backend');
    }

    const data = await response.json();
    return NextResponse.json(data);

  } catch (error) {
    console.error('Error in carbon credits summary API:', error);
    return NextResponse.json(
      { error: 'Failed to fetch carbon credits summary' },
      { status: 500 }
    );
  }
}