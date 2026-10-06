import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002';

/**
 * GET /api/child-devices
 * Proxies GET /api/child-devices/list from Express backend (port 3002).
 * Returns { devices: ChildDevice[], total: number }
 */
export async function GET(request: NextRequest) {
  try {
    const accessToken = request.headers.get('authorization')?.replace('Bearer ', '');

    if (!accessToken) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const backendRes = await fetch(`${BACKEND_URL}/api/child-devices/list`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      // Abort after 8s to avoid hanging Next.js routes
      signal: AbortSignal.timeout(8000),
    });

    if (backendRes.status === 401) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!backendRes.ok) {
      const text = await backendRes.text().catch(() => '');
      console.error('[child-devices proxy] backend error', backendRes.status, text);
      return NextResponse.json(
        { error: 'Backend error', status: backendRes.status },
        { status: 502 }
      );
    }

    const data = await backendRes.json();
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[child-devices proxy] fetch failed:', message);
    return NextResponse.json({ error: 'Failed to fetch child devices' }, { status: 500 });
  }
}
