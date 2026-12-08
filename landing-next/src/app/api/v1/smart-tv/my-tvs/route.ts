import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

/**
 * GET /api/v1/smart-tv/my-tvs
 * Returns all paired Smart TVs for the authenticated user.
 */
export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const cookieHeader = request.headers.get('cookie') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/my-tvs`, {
      headers: {
        Authorization: authHeader,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Propagar errores de auth del backend — un 401 no es "backend offline".
    if (backendRes && (backendRes.status === 401 || backendRes.status === 403)) {
      return NextResponse.json(
        { success: false, error: 'No autenticado', code: 'UNAUTHORIZED' },
        { status: backendRes.status }
      );
    }

    // Backend offline: no inventar TVs del usuario.
    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — no se pudieron obtener las Smart TVs',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[My TVs]', error);
    return NextResponse.json(
      { success: false, error: 'Error obteniendo Smart TVs' },
      { status: 500 }
    );
  }
}
