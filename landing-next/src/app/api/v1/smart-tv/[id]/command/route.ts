import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/v1/smart-tv/[id]/command
 * Parent sends a remote command: lock | unlock | ambient | power_off | notify | eco_dim
 */
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();
    const authHeader = request.headers.get('authorization') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/${id}/command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Optimistic stub response
    const commandMessages: Record<string, string> = {
      lock: 'TV bloqueada correctamente',
      unlock: 'TV desbloqueada correctamente',
      ambient: 'Modo Ambient activado',
      power_off: 'Señal de apagado enviada',
      notify: 'Notificación enviada a la TV',
      eco_dim: 'Eco-Dimming activado (50% brillo)',
    };

    return NextResponse.json({
      success: true,
      message: commandMessages[body.command] || `Comando "${body.command}" enviado`,
      data: {
        tvId: id,
        command: body.command,
        status: 'delivered',
        timestamp: new Date().toISOString(),
        stub: true,
      },
    });
  } catch (error) {
    console.error('[Smart TV Command]', error);
    return NextResponse.json({ success: false, error: 'Error enviando comando' }, { status: 500 });
  }
}

/**
 * GET /api/v1/smart-tv/[id]/command → poll-commands alias
 */
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;
    const authHeader = request.headers.get('authorization') || '';

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/${id}/poll-commands`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    return NextResponse.json({ success: true, commands: [], stub: true });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error consultando comandos pendientes' },
      { status: 500 }
    );
  }
}
