import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

/**
 * POST /api/v1/smart-tv/pair
 * Parent pairs a TV using the 6-digit PIN / QR code shown on TV screen.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const authHeader = request.headers.get('authorization') || '';
    const cookieHeader = request.headers.get('cookie') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/pair`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Backend offline: NO fingir un emparejamiento exitoso — la UI diría que
    // la TV quedó vinculada cuando no pasó nada.
    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — no se pudo emparejar la TV',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Pair]', error);
    return NextResponse.json({ success: false, error: 'Error emparejando TV' }, { status: 500 });
  }
}
