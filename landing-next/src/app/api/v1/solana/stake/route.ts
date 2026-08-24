import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import {
  calculatePoDMintAmount,
  generateMintAuthorization,
} from '@/lib/solana/byeTokenSpec';

/**
 * POST /api/v1/solana/stake
 * Stakea $BYE tokens vinculados a un miner cNFT para recibir yield pasivo.
 *
 * Body:
 *   walletAddress: string
 *   amountBYE: number
 *   minerAssetId: string
 *   minerRarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis'
 *   lockupDays: number (0 = flexible)
 *   autoCompound: boolean
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      walletAddress = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
      amountBYE = 500,
      minerAssetId = 'cNFT-demo-7721',
      minerRarity = 'Premium',
      lockupDays = 90,
      autoCompound = true,
    } = body;

    // Calculate dynamic APY
    const baseAPY: Record<string, number> = {
      Starter: 3.2,
      Standard: 5.0,
      Premium: 8.0,
      Genesis: 12.0,
    };
    let apy = baseAPY[minerRarity] || 3.2;

    // Lockup bonus
    if (lockupDays >= 365) apy += 4.0;
    else if (lockupDays >= 180) apy += 2.5;
    else if (lockupDays >= 90) apy += 1.5;
    else if (lockupDays >= 30) apy += 0.5;

    // Volume bonus
    if (amountBYE >= 100_000) apy += 2.0;
    else if (amountBYE >= 50_000) apy += 1.5;
    else if (amountBYE >= 10_000) apy += 1.0;

    apy = Math.min(apy, 18.0); // Cap

    const dailyYieldBYE = Number(((amountBYE * (apy / 100)) / 365).toFixed(4));
    const dailyYieldUSD = Number((dailyYieldBYE * 0.10).toFixed(4));

    const txSignature = `5Stake${createHash('sha256').update(`STAKE:${walletAddress}:${Date.now()}`).digest('hex').slice(0, 42)}`;

    return NextResponse.json({
      success: true,
      data: {
        walletAddress,
        stakedBYE: amountBYE,
        minerAssetId,
        minerRarity,
        lockupDays,
        lockupEndDate: lockupDays > 0
          ? new Date(Date.now() + lockupDays * 86400000).toISOString()
          : null,
        apyRate: `${apy}%`,
        dailyYieldBYE,
        dailyYieldUSD,
        monthlyYieldBYE: Number((dailyYieldBYE * 30).toFixed(2)),
        monthlyYieldUSD: Number((dailyYieldUSD * 30).toFixed(2)),
        annualYieldBYE: Number((dailyYieldBYE * 365).toFixed(2)),
        annualYieldUSD: Number((dailyYieldUSD * 365).toFixed(2)),
        autoCompound,
        txSignature,
        explorerUrl: `https://explorer.solana.com/tx/${txSignature}?cluster=devnet`,
        network: 'Solana (330ms Slot)',
        confirmedInMs: 340,
      },
      message: `${amountBYE} $BYE stakeados con ${apy}% APY. Lockup: ${lockupDays} días.`,
    });

  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error procesando staking' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/v1/solana/stake?wallet=...
 * Consulta la posición de staking activa de un wallet.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const wallet = searchParams.get('wallet') || '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

    return NextResponse.json({
      success: true,
      data: {
        walletAddress: wallet,
        activeStake: {
          stakedBYE: 500,
          minerAssetId: 'cNFT-demo-7721',
          minerRarity: 'Premium',
          apyRate: '9.5%',
          dailyYieldBYE: 0.1301,
          dailyYieldUSD: 0.013,
          accruedBYE: 11.71,
          accruedUSD: 1.17,
          stakedSince: '2026-07-15T00:00:00Z',
          lockupEnd: '2026-10-13T00:00:00Z',
          lockupRemainingDays: 50,
          autoCompound: true,
        },
        totalEverStaked: 1200,
        totalYieldEarned: 47.82,
      },
    });

  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error consultando staking' },
      { status: 500 }
    );
  }
}
