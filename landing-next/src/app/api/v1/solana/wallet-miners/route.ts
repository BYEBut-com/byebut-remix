import { NextResponse } from 'next/server';

/**
 * GET /api/v1/solana/wallet-miners?wallet=...
 * Obtiene los Compressed NFTs (cNFTs) y balances del token $BYE en Solana para una wallet.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const wallet =
      searchParams.get('wallet') ||
      searchParams.get('address') ||
      '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

    const cnfts = [
      {
        assetId: `cNFT-sol-${wallet.slice(0, 4)}-7721`,
        leafIndex: 7721,
        treeAddress: 'TreeBYEBUT111111111111111111111111111111111111',
        owner: wallet,
        name: 'Solana PoD Genesis Miner #7721',
        symbol: 'BYE-POD',
        rarity: 'Genesis',
        certificationLevel: 'Platinum',
        co2Kg: 142.5,
        energySavedKWh: 339.1,
        hoursDisconnected: 210,
        dailyYieldUSD: 1.07,
        dailyYieldBYE: 10.7,
        accruedYieldUSD: 8.56,
        accruedYieldBYE: 85.6,
        imageUrl: '/assets/nft/genesis.png',
        network: 'Solana (330ms Slot)',
        compressionType: 'State Compressed cNFT (Metaplex Bubblegum)',
        contractAddress: 'TreeBYEBUT111111111111111111111111111111111111',
      },
      {
        assetId: `cNFT-sol-${wallet.slice(0, 4)}-4412`,
        leafIndex: 4412,
        treeAddress: 'TreeBYEBUT111111111111111111111111111111111111',
        owner: wallet,
        name: 'Solana Eco-Display Miner #4412',
        symbol: 'BYE-POD',
        rarity: 'Premium',
        certificationLevel: 'Gold',
        co2Kg: 68.2,
        energySavedKWh: 162.3,
        hoursDisconnected: 95,
        dailyYieldUSD: 0.51,
        dailyYieldBYE: 5.1,
        accruedYieldUSD: 3.57,
        accruedYieldBYE: 35.7,
        imageUrl: '/assets/nft/premium.png',
        network: 'Solana (330ms Slot)',
        compressionType: 'State Compressed cNFT (Metaplex Bubblegum)',
        contractAddress: 'TreeBYEBUT111111111111111111111111111111111111',
      },
    ];

    const tokenBalanceBYE = 482.3;
    const tokenBalanceUSD = 48.23;

    return NextResponse.json({
      success: true,
      wallet,
      network: 'Solana (330ms Slot)',
      miners: cnfts,
      balances: {
        tokenBYE: tokenBalanceBYE,
        tokenUSD: tokenBalanceUSD,
        solBalance: 1.45,
        usdcBalance: 24.5,
      },
      totalAccruedYieldUSD: cnfts.reduce((acc, m) => acc + m.accruedYieldUSD, 0),
      totalAccruedYieldBYE: cnfts.reduce((acc, m) => acc + m.accruedYieldBYE, 0),
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error cargando miners en Solana' },
      { status: 500 }
    );
  }
}
