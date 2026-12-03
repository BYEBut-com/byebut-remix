import { NextResponse } from 'next/server';

const EXPRESS_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/v1/smart-tv/[id]/poll-commands
 * La TV (PWA) consulta comandos pendientes del panel.
 * El backend los marca como 'delivered' al responder — por eso la página
 * debe pollear cada ~15s y ejecutar cada comando recibido.
 * No requiere auth: el deviceId es el secreto implícito del dispositivo.
 */
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;

    const backendRes = await fetch(`${EXPRESS_API}/api/v1/smart-tv/${id}/poll-commands`, {
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);

    if (backendRes && backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }

    // Backend caído: devolver lista vacía (no error) para que la TV siga
    // operando en modo local. El badge de conexión ya refleja el estado.
    return NextResponse.json({ success: true, commands: [], backend_offline: true });
  } catch (error) {
    console.error('[Smart TV Poll Commands]', error);
    return NextResponse.json(
      { success: false, error: 'Error consultando comandos pendientes' },
      { status: 500 }
    );
  }
}
