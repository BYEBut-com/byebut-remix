import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

export async function POST(request: Request) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch {
      // Body is optional
    }

    const { minerId, walletAddress, claimedAmountUSD = 0.24 } = body as any;

    const txHash = `0x${createHash('sha256')
      .update(`CLAIM-YIELD:${walletAddress || 'USER'}:${Date.now()}`)
      .digest('hex')}`;
    const claimTimestamp = new Date().toISOString();

    const claimedData = {
      success: true,
      claimedUSD: Number(claimedAmountUSD) || 0.24,
      co2KgOffset: Number(((Number(claimedAmountUSD) || 0.24) * 20).toFixed(2)),
      txHash,
      explorerUrl: `https://amoy.polygonscan.com/tx/${txHash}`,
      network: 'Polygon Amoy (80002)',
      timestamp: claimTimestamp,
      minerId: minerId || 'all-miners',
      walletAddress: walletAddress || null,
      nextClaimAvailableAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };

    return NextResponse.json(claimedData);
  } catch (error) {
    console.error('[ClaimYield] Error:', error);
    return NextResponse.json({ success: false, error: 'Error claiming yield' }, { status: 500 });
  }
}
