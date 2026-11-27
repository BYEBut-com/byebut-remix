import { NextResponse } from 'next/server';

/**
 * POST /api/payments/solana-pay
 *
 * HONESTO (auditoría 2026-11-27): la implementación anterior generaba una
 * Solana Pay URL apuntando a una tesorería hardcodeada no verificable y sin
 * verificación on-chain del pago. 501 hasta tener programa desplegado,
 * RPC configurada y verificación de settlement real.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_PAY_NOT_IMPLEMENTED',
      message:
        'Solana Pay no está disponible todavía: falta verificación on-chain del pago. Usá Mercado Pago.',
    },
    { status: 501 }
  );
}

/**
 * GET /api/payments/solana-pay?reference=...
 * Sin pagos emitidos no hay referencias que consultar — 501 honesto.
 */
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_PAY_NOT_IMPLEMENTED',
      message: 'Solana Pay no está disponible todavía.',
    },
    { status: 501 }
  );
}
