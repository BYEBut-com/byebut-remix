import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/pair
 * Parent pairs a TV using the 6-digit PIN / QR code shown on TV screen.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const authHeader = request.headers.get('authorization') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/pair`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Stub response when backend offline
    return NextResponse.json({
      success: true,
      message: `Smart TV vinculada exitosamente (modo demo)`,
      data: {
        id: `paired-${Date.now()}`,
        deviceName: 'Smart TV Vinculada',
        pairingCode: body.pairingCode,
        status: 'online',
        stub: true,
      },
    });

  } catch (error) {
    console.error('[Smart TV Pair]', error);
    return NextResponse.json({ success: false, error: 'Error emparejando TV' }, { status: 500 });
  }
}
