import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { authorizeIDEAccess } from '@/lib/ide-access';

// Proxy vía Express backend (:3002): el sidecar :8087 exige x-sidecar-key
// y ese secret vive solo server-side en Express (proxyToSidecar).
const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3002';

export async function GET(req: NextRequest) {
  const access = await authorizeIDEAccess(
    req.headers,
    (await cookies()).get('byebut_session')?.value
  );
  if (!access.allowed) {
    return NextResponse.json({ error: 'Autenticación requerida' }, { status: access.status });
  }

  try {
    const response = await fetch(`${BACKEND_URL}/api/v1/predictions/tech-radar/signals`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: `Backend respondió ${response.status}` }, { status: 502 });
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
