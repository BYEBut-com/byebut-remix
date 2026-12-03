import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * GET/POST /api/v1/smart-tv/billing/quote
 * Quote de billing para el SKU tvScreenSaaS (Smart TV / DOOH comercial).
 * Requiere auth — el backend valida membresía de la org (assertOrgAccess).
 * Es una cotización estimada (isQuote: true), no un cobro.
 */

async function proxyToBackend(request: Request, backendUrl: string, init: RequestInit) {
  const authHeader = request.headers.get('authorization') || '';
  const cookieHeader = request.headers.get('cookie') || '';
  const backendRes = await fetch(backendUrl, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);

  if (backendRes && backendRes.ok) {
    const data = await backendRes.json();
    return NextResponse.json(data);
  }

  if (backendRes && backendRes.status === 401) {
    return NextResponse.json(
      { success: false, error: 'No autenticado', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  if (backendRes && backendRes.status === 403) {
    return NextResponse.json(
      { success: false, error: 'Sin acceso a esta organización', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }
  if (backendRes && backendRes.status === 400) {
    const data = await backendRes.json().catch(() => null);
    return NextResponse.json(
      data || { success: false, error: 'Parámetros inválidos', code: 'BAD_REQUEST' },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      success: false,
      error: 'Backend no disponible — no se pudo generar el quote',
      code: 'BACKEND_OFFLINE',
    },
    { status: 503 }
  );
}

export async function GET(request: Request) {
  try {
    const { search } = new URL(request.url);
    return await proxyToBackend(request, `${EXPRESS_API}/api/v1/smart-tv/billing/quote${search}`, {
      method: 'GET',
    });
  } catch (error) {
    console.error('[Smart TV Billing Quote GET]', error);
    return NextResponse.json(
      { success: false, error: 'Error generando quote de billing' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    return await proxyToBackend(request, `${EXPRESS_API}/api/v1/smart-tv/billing/quote`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    console.error('[Smart TV Billing Quote POST]', error);
    return NextResponse.json(
      { success: false, error: 'Error generando quote de billing' },
      { status: 500 }
    );
  }
}
