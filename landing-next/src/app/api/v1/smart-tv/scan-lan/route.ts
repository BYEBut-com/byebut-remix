import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/scan-lan
 * Triggers SSDP/UPnP local network scan for Smart TVs.
 */
export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const cookieHeader = request.headers.get('cookie') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/scan-lan`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      signal: AbortSignal.timeout(8000), // LAN scan can take a few seconds
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Backend offline: no se escaneó nada — reportar fallo honesto.
    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — escaneo LAN no ejecutado',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Scan LAN]', error);
    return NextResponse.json(
      { success: false, error: 'Error escaneando red local' },
      { status: 500 }
    );
  }
}
