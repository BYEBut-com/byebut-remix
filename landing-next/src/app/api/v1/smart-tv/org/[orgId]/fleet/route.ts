import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

interface RouteParams {
  params: Promise<{ orgId: string }>;
}

/**
 * GET /api/v1/smart-tv/org/[orgId]/fleet
 * Fleet agregado de pantallas por organización (vertical comercial).
 * Requiere auth — el backend valida membresía de la org (assertOrgAccess).
 */
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { orgId } = await params;
    const authHeader = request.headers.get('authorization') || '';
    const cookieHeader = request.headers.get('cookie') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/org/${orgId}/fleet`, {
      headers: {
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

    return NextResponse.json(
      {
        success: false,
        error: 'Backend no disponible — no se pudo obtener el fleet',
        code: 'BACKEND_OFFLINE',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('[Smart TV Fleet]', error);
    return NextResponse.json(
      { success: false, error: 'Error obteniendo fleet de la organización' },
      { status: 500 }
    );
  }
}
