import { NextRequest, NextResponse } from 'next/server';

/**
 * Proxy genérico hacia el backend Express local (:3002 por defecto).
 * Reenvía método, path relativo a /api/v1, body y headers de auth.
 * Nunca inventa datos: si el backend no responde, devuelve 503 honesto.
 */

const BACKEND_URL =
  process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

function backendUnavailable(path: string, detail: string) {
  return NextResponse.json(
    {
      success: false,
      error: 'BACKEND_UNAVAILABLE',
      message: `Backend local no disponible para ${path}: ${detail}`,
    },
    { status: 503 }
  );
}

export async function proxyToBackend(
  req: NextRequest,
  backendPath: string,
  init?: { method?: string }
): Promise<NextResponse> {
  const url = new URL(req.url);
  const target = `${BACKEND_URL}/api/v1${backendPath}${url.search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
  });
  if (!headers.has('content-type')) headers.set('content-type', 'application/json');

  let body: BodyInit | undefined;
  if (init?.method && init.method !== 'GET' && init.method !== 'HEAD') {
    body = await req.text();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: init?.method || req.method,
      headers,
      body,
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });
  } catch (e) {
    return backendUnavailable(backendPath, e instanceof Error ? e.message : String(e));
  }

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') || 'application/json',
    },
  });
}
