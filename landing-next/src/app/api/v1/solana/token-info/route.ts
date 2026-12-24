import { NextResponse } from 'next/server';
import {
  BYE_TOKEN_CONFIG,
  BYE_TOKENOMICS,
  calculatePoDMintAmount,
  calculateStakingAPY,
  generateMintAuthorization,
} from '@/lib/solana/byeTokenSpec';

/**
 * GET /api/v1/solana/token-info
 * Consulta de la SPEC del token $BYE (diseño, no despliegue): config,
 * tokenomics, estimaciones ilustrativas y status.
 *
 * HONESTO (2026-12-24): NO hay token $BYE desplegado on-chain — el
 * mintAddress es placeholder y no existe programa Anchor. Por eso:
 *  - `token`/`tokenomics` describen la especificación de diseño.
 *  - `illustrativeStats` son números de ejemplo (simulated: true), NO
 *    métricas de mercado reales.
 *  - `walletData` es una posición de ejemplo para cualquier wallet
 *    (simulated: true), NO un balance real.
 *  - `simulation` (solo con ?simulate=true) muestra la fórmula de
 *    minteo PoD con un hash de autorización — NO es una firma ni una
 *    transacción.
 *
 * Query params opcionales:
 *   ?wallet=<address>   → incluye posición ilustrativa de ejemplo
 *   ?simulate=true      → simula un minteo PoD con datos de ejemplo
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const wallet = searchParams.get('wallet');
    const simulate = searchParams.get('simulate') === 'true';

    // ── Token Config ──────────────────────────────────
    const tokenInfo = {
      name: BYE_TOKEN_CONFIG.name,
      symbol: BYE_TOKEN_CONFIG.symbol,
      decimals: BYE_TOKEN_CONFIG.decimals,
      maxSupply: BYE_TOKEN_CONFIG.maxSupply.toLocaleString(),
      mintAddress: BYE_TOKEN_CONFIG.mintAddress,
      tokenProgram: 'SPL Token-2022 (Token Extensions) — spec, no deployado',
      network: 'Solana Mainnet-Beta (spec — sin mint desplegado)',
      polygonBridge: 'Polygon PoS (ERC-20 Mirror)',
      extensions: {
        transferHook: `Burn ${BYE_TOKEN_CONFIG.extensions.transferHook.burnRatePerTransfer * 100}% por transferencia`,
        interestBearing: `${BYE_TOKEN_CONFIG.extensions.interestBearing.baseRateAPY}% — ${BYE_TOKEN_CONFIG.extensions.interestBearing.maxRateAPY}% APY`,
        metadata: 'On-chain (updateable by multisig)',
        permanentDelegate: 'Treasury recovery enabled',
      },
    };

    // ── Tokenomics ──────────────────────────────────
    const tokenomics = {
      totalSupply: BYE_TOKENOMICS.totalSupply.toLocaleString(),
      preMine: 'CERO — 100% earned via Proof of Disconnect',
      allocation: Object.entries(BYE_TOKENOMICS.allocation).map(([key, val]) => ({
        category: key,
        percentage: `${val.percentage}%`,
        tokens: val.tokens.toLocaleString(),
        description: val.description,
      })),
      deflationaryMechanics: {
        transferBurn: `${BYE_TOKENOMICS.deflationaryMechanics.transferBurn.rate * 100}% por transferencia`,
        buybackBurn: `${BYE_TOKENOMICS.deflationaryMechanics.buybackBurn.revenueShare * 100}% de ingresos enterprise`,
        buybackFrequency: BYE_TOKENOMICS.deflationaryMechanics.buybackBurn.frequency,
        epochBurn: BYE_TOKENOMICS.deflationaryMechanics.epochBurn.description,
      },
    };

    // ── Estadísticas ilustrativas (NO son datos de mercado reales) ──
    const illustrativeStats = {
      simulated: true,
      note: 'Valores de ejemplo para ilustrar la tokenomics — no existe token on-chain del que medir supply, precio ni holders.',
      currentCirculatingSupply: 4_285_720,
      totalBurned: 21_428,
      totalMintedToday: 82_150,
      dailyMintCapRemaining: 150_000 - 82_150,
      averageAPY: '6.8%',
      totalStaked: 1_247_300,
      stakedPercentage: '29.1%',
      priceSolana: '$0.10 USDC',
      pricePolygon: '$0.10 USDC',
      marketCapUSD: '$428,572',
      volume24hUSD: '$12,847',
      holders: 1_847,
    };

    // ── Wallet-specific data (posición de ejemplo, NO balance real) ──
    let walletData = null;
    if (wallet) {
      const stakingAPY = calculateStakingAPY({
        minerRarity: 'Premium',
        stakedBYE: 5000,
      });

      walletData = {
        simulated: true,
        note: 'Posición ilustrativa fija — no hay ledger on-chain ni indexación de wallets $BYE.',
        address: wallet,
        balanceBYE: 482.3,
        balanceUSD: 48.23,
        stakedBYE: 200.0,
        stakingAPY: `${stakingAPY}%`,
        pendingRewardsBYE: 3.45,
        pendingRewardsUSD: 0.345,
        totalEarnedBYE: 682.3,
        totalBurnedBYE: 3.41,
        miners: 2,
        lastPoDSessionAge: '2h 15m',
      };
    }

    // ── PoD Mint Simulation ──────────────────────────
    let simulation = null;
    if (simulate) {
      const byeEarned = calculatePoDMintAmount({
        co2AvoidedKg: 2.5,
        minerRarity: 'Premium',
        consecutiveDaysStreak: 7,
      });

      const authorization = generateMintAuthorization({
        walletAddress: wallet || '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
        byeAmount: byeEarned,
        sessionId: `sim-${Date.now()}`,
        timestamp: Date.now(),
      });

      simulation = {
        scenario: '2.5 kg CO₂ evitados con miner Premium y 7 días de racha',
        byeTokensEarned: byeEarned,
        usdValueAtCurrentPrice: Number((byeEarned * 0.1).toFixed(2)),
        formula: 'CO₂_kg × 10 × RarityMultiplier(2.5x) × (1 + StreakBonus(35%))',
        mintAuthorizationHash: authorization,
        // Hash sha256 determinista de la spec — NO es firma ni tx.
        estimatedSlotMs: 330,
      };
    }

    return NextResponse.json({
      success: true,
      onChainStatus: {
        deployed: false,
        note: 'Especificación de diseño — no hay programa Anchor, mint ni staking $BYE en Solana. Las rutas de mint/stake/yield devuelven 503.',
      },
      token: tokenInfo,
      tokenomics,
      illustrativeStats,
      walletData,
      simulation,
      contracts: {
        solana: {
          tokenProgram: 'SPL Token-2022',
          mintAddress: BYE_TOKEN_CONFIG.mintAddress,
          anchorProgram: 'byebut_pod_token v1.0.0',
        },
        polygon: {
          contractName: 'ByeButToken.sol',
          standard: 'ERC-20 + EIP-2612 Permit',
          carbonNFT: 'ByeButCarbonNFT.sol (ERC-721 Enumerable)',
          network: 'Polygon PoS / Amoy Testnet',
        },
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error fetching token info' },
      { status: 500 }
    );
  }
}
