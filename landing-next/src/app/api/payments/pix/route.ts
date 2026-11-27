import { NextResponse } from 'next/server';

/**
 * POST /api/payments/pix
 *
 * HONESTO (auditoría 2026-11-27): no existe PSP real para Pix — la
 * implementación anterior fabricaba un string EMV "Copia e Cola" con CRC
 * inválido que ningún banco puede procesar. 501 hasta integrar un
 * proveedor real (p.ej. dLocal BR o Mercado Pago Pix).
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'PIX_NOT_IMPLEMENTED',
      message:
        'El pago con Pix no está disponible todavía: no hay pasarela de pago configurada para BRL/Pix. Usá Mercado Pago.',
    },
    { status: 501 }
  );
}
