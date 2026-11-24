import { NextResponse } from 'next/server';

// Proxy vía Express backend (:3002): el sidecar :8087 exige x-sidecar-key
// y ese secret vive solo server-side en Express (proxyToSidecar).
const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3002';

export async function GET() {
  try {
    const response = await fetch(
      `${BACKEND_URL}/api/v1/predictions/tech-radar/signals`,
      {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: `Backend respondió ${response.status}` },
        { status: 502 }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: 'Backend no disponible', details: String(error) },
      { status: 502 }
    );
  }
}
