import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/v1/smart-tv/[id]/stats
 * Agregados de sesiones/CO₂ de una TV (paneles y dashboards).
 */
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;
    const authHeader = request.headers.get('authorization') || '';
    const cookieHeader = request.headers.get('cookie') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/${id}/stats`, {
      headers: {
        Authorization: authHeader,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — no se pudieron obtener las stats de la TV',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Stats]', error);
    return NextResponse.json(
      { success: false, error: 'Error obteniendo stats de la TV' },
      { status: 500 }
    );
  }
}
