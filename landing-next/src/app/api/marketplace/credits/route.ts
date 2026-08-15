import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function GET(request: NextRequest) {
  try {
    // Llamar al Go Backend para listar créditos en marketplace
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/marketplace/credits`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      throw new Error('Error fetching marketplace credits from Go Backend');
    }

    const data = await response.json();
    return NextResponse.json(data);

  } catch (error) {
    console.error('Error in marketplace credits API:', error);
    return NextResponse.json(
      { error: 'Failed to fetch marketplace credits' },
      { status: 500 }
    );
  }
}