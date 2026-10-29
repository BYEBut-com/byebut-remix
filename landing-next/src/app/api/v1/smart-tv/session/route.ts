import { NextResponse } from 'next/server';
import { headers } from 'next/headers';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/session
 * TV streams heartbeat / active viewing / ambient session data.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { smartTvId, durationMinutes, appName, mode } = body;

    if (!smartTvId || !durationMinutes || !mode) {
      return NextResponse.json(
        { success: false, error: 'smartTvId, durationMinutes y mode son requeridos' },
        { status: 400 }
      );
    }

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Fallback: acknowledge without persisting (Express offline)
    const co2GramsSaved =
      mode === 'eco_dimmed'
        ? Number((((durationMinutes * 0.105 * 0.42) / 60) * 1000).toFixed(2)) // 105W saved * minutes
        : Number((((durationMinutes * 0.03 * 0.42) / 60) * 1000).toFixed(2)); // ambient baseline

    return NextResponse.json({
      success: true,
      data: {
        sessionId: `stub-sess-${Date.now()}`,
        smartTvId,
        durationMinutes,
        mode,
        co2GramsSaved,
        energySavedWh: Number(((co2GramsSaved / 0.42) * 1000).toFixed(2)),
        stub: true,
      },
    });
  } catch (error) {
    console.error('[Smart TV Session]', error);
    return NextResponse.json(
      { success: false, error: 'Error registrando sesión de TV' },
      { status: 500 }
    );
  }
}
