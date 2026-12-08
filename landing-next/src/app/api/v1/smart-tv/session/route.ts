import { NextResponse } from 'next/server';
import { headers } from 'next/headers';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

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

    // Backend offline: acusar recibo sin persistir perdería la sesión de
    // forma silenciosa (CO₂/energía no registrados). Mejor fallar honesto.
    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — sesión de TV no registrada',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Session]', error);
    return NextResponse.json(
      { success: false, error: 'Error registrando sesión de TV' },
      { status: 500 }
    );
  }
}
