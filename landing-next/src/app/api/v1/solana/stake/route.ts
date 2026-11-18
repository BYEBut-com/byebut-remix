import { NextResponse } from 'next/server';

/**
 * POST /api/v1/solana/stake
 *
 * HONESTO: no hay programa de staking $BYE desplegado en Solana — la
 * implementación anterior fabricaba txSignature, confirmedInMs y explorerUrl.
 * 503 honesto.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_NOT_IMPLEMENTED',
      message:
        'El staking de $BYE en Solana no está implementado on-chain. No se devuelven transacciones simuladas.',
    },
    { status: 503 }
  );
}
