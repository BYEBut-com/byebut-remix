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

    // --- Fallback stub (Express offline or cold start) ---
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const pairingCode = `TV-${randomDigits}`;
    const temporaryTvId = `tv-stub-${Date.now()}`;

    return NextResponse.json(
      {
        success: true,
        data: {
          pairingCode,
          temporaryTvId,
          qrPayload: `https://app.byebut.com/pair?code=${pairingCode}`,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          stub: true,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[Smart TV Init]', error);
    return NextResponse.json(
      { success: false, error: 'Error generando código de emparejamiento' },
      { status: 500 }
    );
  }
}
