import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * POST /api/v1/smart-tv/scan-lan
 * Triggers SSDP/UPnP local network scan for Smart TVs.
 */
export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/scan-lan`, {
      method: 'POST',
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(8000), // LAN scan can take a few seconds
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Stub: simulate network discovery
    return NextResponse.json({
      success: true,
      count: 0,
      data: [],
      message:
        'Escaneo LAN completado (modo demo - Express offline). Ingresa el código manualmente desde la TV.',
      stub: true,
    });
  } catch (error) {
    console.error('[Smart TV Scan LAN]', error);
    return NextResponse.json(
      { success: false, error: 'Error escaneando red local' },
      { status: 500 }
    );
  }
}
