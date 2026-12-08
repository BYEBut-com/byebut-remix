import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3102';

/**
 * GET /api/child-devices
 * Proxies GET /api/child-devices/list from Express backend (port 3002).
 * Returns { devices: ChildDevice[], total: number }
 */
export async function GET(request: NextRequest) {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const auth = request.headers.get('authorization');
    if (auth) headers['Authorization'] = auth;

    const res = await fetch(`${BACKEND_URL}/api/child-devices/list${request.nextUrl.search}`, {
      headers,
      cache: 'no-store',
    });

    const body = await res.text();
    return new NextResponse(body, {
      status: res.status,
      headers: { 'Content-Type': res.headers.get('content-type') || 'application/json' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[child-devices] error:', message);
    return NextResponse.json({ error: 'Failed to fetch child devices' }, { status: 502 });
  }
}
