import { NextResponse } from 'next/server';

const SIDECAR_URL = process.env.MEDIA_SIDECAR_URL ?? 'http://127.0.0.1:8083';

/**
 * GET /api/media-health
 * Verifica si el media sidecar está disponible antes de que el cliente
 * intente cargar videos. El fetch es server-side: si el sidecar está caído,
 * el browser no ve ERR_CONNECTION_REFUSED en consola.
 */
export async function GET() {
  try {
    const res = await fetch(`${SIDECAR_URL}/api/v1/media/templates/nature.mp4`, {
      method: 'HEAD',
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    return NextResponse.json({ available: res.ok }, { status: 200 });
  } catch {
    return NextResponse.json({ available: false }, { status: 200 });
  }
}
