import { NextResponse } from 'next/server';
import { solanaService } from '@/lib/solana/solanaService';

/**
 * POST /api/v1/solana/mint-cnft
 * Acuña un Compressed NFT (cNFT) en Solana en ~300-350ms con respaldo Proof of Disconnect.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      walletAddress = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
      co2Kg = 25,
      hoursDisconnected = 60,
      customName,
      deviceId,
    } = body;

    const cnft = await solanaService.mintCompressedNFT({
      walletAddress,
      co2Kg: Number(co2Kg) || 25,
      hoursDisconnected: Number(hoursDisconnected) || 60,
      customName,
      deviceId,
    });

    return NextResponse.json(
      {
        success: true,
        data: cnft,
        network: 'Solana Devnet/Mainnet (330ms Slot)',
        technology: 'State Compression (SPL Bubblegum cNFT)',
        message: `Compressed NFT acuñado exitosamente en 330ms. Costo de gas: ~$0.00005 USD`,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[Solana Mint cNFT Route] Error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Error acuñando cNFT en Solana' },
      { status: 500 }
    );
  }
}
