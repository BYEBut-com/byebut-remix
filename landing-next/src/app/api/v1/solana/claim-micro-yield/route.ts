import { NextResponse } from 'next/server';

/**
 * POST /api/v1/solana/claim-micro-yield
 *
 * HONESTO: no hay backend de staking/yield on-chain real — la implementación
 * anterior fabricaba txSignature y explorerUrl. 503 honesto.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_NOT_IMPLEMENTED',
      message:
        'El claim de micro-yield en Solana no está implementado on-chain. No se devuelven transacciones simuladas.',
    },
    { status: 503 }
  );
}
