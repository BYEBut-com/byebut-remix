import { NextRequest, NextResponse } from 'next/server';

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || 'http://localhost:8081';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const { organizationId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const period = searchParams.get('period') || 'month';

    // Convertir periodo a formato esperado por Go Backend
    const periodMap: Record<string, string> = {
      'week': 'weekly',
      'month': 'monthly',
      'quarter': 'quarterly',
      'year': 'yearly'
    };

    const periodType = periodMap[period] || 'monthly';

    // Llamar al Go Backend para obtener métricas agregadas
    const response = await fetch(
      `${GO_BACKEND_URL}/api/v1/carbon/aggregated/${organizationId}?period_type=${periodType}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        cache: 'no-store', // Desactivar caché para datos en tiempo real
      }
    );

    if (!response.ok) {
      // Si no hay datos agregados, intentar obtener métricas crudas
      const rawResponse = await fetch(
        `${GO_BACKEND_URL}/api/v1/carbon/organization/${organizationId}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        }
      );

      if (rawResponse.ok) {
        const rawData = await rawResponse.json();
        return NextResponse.json(rawData);
      }

      throw new Error('Error fetching carbon metrics from Go Backend');
    }

    const data = await response.json();

    // Formatear respuesta para el frontend
    if (data.metrics && data.metrics.length > 0) {
      const latestMetrics = data.metrics[0];
      return NextResponse.json({
        total_energy_saved_kwh: latestMetrics.total_energy_saved_kwh || 0,
        total_co2_saved_tonnes: latestMetrics.total_co2_saved_tonnes || 0,
        total_credits_issued: latestMetrics.total_credits_issued || 0,
        active_credits: latestMetrics.active_credits || 0,
        device_count: latestMetrics.device_count || 0,
        employee_count: latestMetrics.employee_count || 0,
        monetary_value_usd: latestMetrics.monetary_value_usd || 0,
        productivity_value_usd: latestMetrics.productivity_value_usd || 0,
        total_value_usd: latestMetrics.total_value_usd || 0,
        carbon_credit_market_value: latestMetrics.carbon_credit_market_value || 0,
        carbon_intensity_avg: latestMetrics.carbon_intensity_avg || 0,
        energy_efficiency_score: latestMetrics.energy_efficiency_score || 0,
        wellness_score: latestMetrics.wellness_score || 0,
        esg_compliance: false, // Se obtendrá del ESG score
        certification_level: 'basic', // Se obtendrá del ESG score
      });
    }

    // Si no hay datos, retornar estructura vacía con valores por defecto
    return NextResponse.json({
      total_energy_saved_kwh: 0,
      total_co2_saved_tonnes: 0,
      total_credits_issued: 0,
      active_credits: 0,
      device_count: 0,
      employee_count: 0,
      monetary_value_usd: 0,
      productivity_value_usd: 0,
      total_value_usd: 0,
      carbon_credit_market_value: 0,
      carbon_intensity_avg: 0,
      energy_efficiency_score: 0,
      wellness_score: 0,
      esg_compliance: false,
      certification_level: 'basic',
    });

  } catch (error) {
    console.error('Error in carbon organization API:', error);
    return NextResponse.json(
      { error: 'Failed to fetch carbon metrics' },
      { status: 500 }
    );
  }
}