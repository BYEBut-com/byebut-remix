import { NextResponse } from 'next/server';

/**
 * POST /api/v1/nft/claim-yield
 *
 * HONESTO: la implementación anterior fabricaba un txHash y un link a
 * polygonscan sin ninguna transacción real. No hay contrato de yield
 * desplegado que reclamar. 503 honesto.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'YIELD_CLAIM_NOT_IMPLEMENTED',
      message:
        'El claim de yield del Carbon NFT no está implementado on-chain. No se devuelven transacciones simuladas.',
    },
    { status: 503 }
  );
}
