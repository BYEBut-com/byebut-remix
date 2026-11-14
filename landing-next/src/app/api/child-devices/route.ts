import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002';

/**
 * GET /api/child-devices
 * Proxies GET /api/child-devices/list from Express backend (port 3002).
 * Returns { devices: ChildDevice[], total: number }
 */
export async function GET(request: NextRequest) {
  try {
    // Development mode - no auth required, return mock data
    const mockDevices = [
      {
        id: 'device-1',
        name: 'Smart TV',
        type: 'tv',
        status: 'online',
        lastSeen: new Date().toISOString(),
      },
      {
        id: 'device-2',
        name: 'Tablet',
        type: 'tablet',
        status: 'offline',
        lastSeen: new Date(Date.now() - 3600000).toISOString(),
      },
      {
        id: 'device-3',
        name: 'Laptop',
        type: 'laptop',
        status: 'online',
        lastSeen: new Date().toISOString(),
      },
    ];

    return NextResponse.json({
      devices: mockDevices,
      total: mockDevices.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[child-devices] error:', message);
    return NextResponse.json({ error: 'Failed to fetch child devices' }, { status: 500 });
  }
}
