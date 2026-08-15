import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const { organizationId } = await params;

    // Llamar al Go Backend para obtener ESG score
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/esg/score/${organizationId}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        cache: 'no-store', // Desactivar caché para datos en tiempo real
      }
    );

    if (!response.ok) {
      // Si no existe el score, intentar calcularlo
      const calculateResponse = await fetch(
        `${GO_BACKEND_URL}/api/v1/esg/calculate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            organization_id: organizationId,
            period_start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 días atrás
            period_end: new Date().toISOString(),
          }),
          cache: 'no-store',
        }
      );

      if (calculateResponse.ok) {
        const calculatedData = await calculateResponse.json();
        return NextResponse.json({
          score: calculatedData.score || 0,
          environmental: calculatedData.environmental || 0,
          social: calculatedData.social || 0,
          governance: calculatedData.governance || 0,
          certification_level: calculatedData.certification_level || 'basic',
          esg_compliance: calculatedData.esg_compliance || false,
        });
      }

      throw new Error('Error fetching ESG score from Go Backend');
    }

    const data = await response.json();

    // Formatear respuesta para el frontend
    return NextResponse.json({
      score: data.score || 0,
      environmental: data.environmental || 0,
      social: data.social || 0,
      governance: data.governance || 0,
      certification_level: data.certification_level || 'basic',
      esg_compliance: data.esg_compliance || false,
    });

  } catch (error) {
    console.error('Error in ESG score API:', error);
    return NextResponse.json(
      { error: 'Failed to fetch ESG score' },
      { status: 500 }
    );
  }
}