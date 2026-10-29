import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * GET /api/v1/smart-tv/my-tvs
 * Returns all paired Smart TVs for the authenticated user.
 */
export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/my-tvs`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Demo stub when backend is offline
    return NextResponse.json({
      success: true,
      data: [
        {
          id: 'demo-tv-living',
          deviceName: 'Smart TV Salón Principal',
          brand: 'Samsung',
          osType: 'Tizen',
          status: 'online',
          pairingCode: 'TV-7921',
          dailyLimitMinutes: 120,
          lastHeartbeat: new Date().toISOString(),
          commercialConfig: null,
        },
        {
          id: 'demo-tv-kids',
          deviceName: 'TV Cuarto Niños',
          brand: 'LG',
          osType: 'webOS',
          status: 'locked',
          pairingCode: 'TV-4433',
          dailyLimitMinutes: 60,
          lastHeartbeat: new Date(Date.now() - 90000).toISOString(),
          commercialConfig: null,
        },
      ],
      stub: true,
    });
  } catch (error) {
    console.error('[My TVs]', error);
    return NextResponse.json(
      { success: false, error: 'Error obteniendo Smart TVs' },
      { status: 500 }
    );
  }
}
