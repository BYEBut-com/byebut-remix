import { NextResponse } from 'next/server';

/**
 * POST /api/carbon/credits/generate — DESHABILITADO (410 Gone)
 *
 * Esta ruta proxificaba el body del cliente a un "Go backend" en :8081 que no
 * existe en el repositorio, sin autenticación. Generar créditos de carbono es
 * una operación privilegiada: debe vivir en el backend Express con auth, no
 * como proxy abierto desde Next.js.
 *
 * Si se necesita esta funcionalidad, implementar en server/routes/ con
 * extractJWT + authenticateUser y reglas de negocio server-side.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: 'ENDPOINT_DISABLED',
      message:
        'La generación de créditos de carbono no está disponible por esta vía. Contactá al equipo de ByeBut.',
    },
    { status: 410 }
  );
}
