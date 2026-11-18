import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/init
 * TV boots up and requests a pairing code + QR payload.
 * Proxies to Express backend. Falls back to a local stub when Express is offline.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Try to proxy to Express backend
    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data, { status: 201 });
    }

    // Backend offline: un pairing code inventado no sirve — la TV mostraría
    // un código que ningún backend reconoce.
    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — no se pudo generar el código de emparejamiento',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Init]', error);
    return NextResponse.json(
      { success: false, error: 'Error generando código de emparejamiento' },
      { status: 500 }
    );
  }
}
