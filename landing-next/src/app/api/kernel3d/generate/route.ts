import { NextRequest, NextResponse } from 'next/server';

const MEDIA_SIDECAR_URL =
  process.env.MEDIA_SIDECAR_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8083';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const tier = req.headers.get('x-byebut-tier') || 'free';

  try {
    const upstream = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/media/kernel3d/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-byebut-tier': tier,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }
    return NextResponse.json({ ...data, source: 'rust-kernel3d' });
  } catch {
    return NextResponse.json(
      {
        error: 'SIDECAR_OFFLINE',
        message: 'rust-media-sidecar no está activo en :8083',
      },
      { status: 503 }
    );
  }
}
