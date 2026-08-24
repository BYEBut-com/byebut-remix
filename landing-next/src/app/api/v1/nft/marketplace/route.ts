import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

let listingsStore = [
  {
    id: 'nft-genesis-001',
    tokenId: '1337',
    name: 'Genesis Carbon Miner #1337',
    rarity: 'Genesis',
    certificationLevel: 'Platinum',
    co2Kg: 125.0,
    energySavedKWh: 277.5,
    hoursDisconnected: 310,
    dailyYieldKg: 0.2625,
    dailyYieldUSD: 0.85,
    estimatedROI: 89,
    priceUSD: 850,
    currentValueUSD: 850,
    status: 'listed',
    imageUrl: '/assets/nft/genesis.png',
    sellerAddress: '0x99A8c...1E24',
    creatorRoyaltyBps: 250, // 2.5%
    marketplaceFeeBps: 500, // 5%
    verificationHash: '0x8f3c7a2b9e1d4f6a0c5b8e7d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a',
    network: 'Polygon Amoy (80002)',
  },
  {
    id: 'nft-premium-002',
    tokenId: '5555',
    name: 'Premium Eco Miner #5555',
    rarity: 'Premium',
    certificationLevel: 'Gold',
    co2Kg: 67.5,
    energySavedKWh: 149.85,
    hoursDisconnected: 165,
    dailyYieldKg: 0.1054,
    dailyYieldUSD: 0.35,
    estimatedROI: 45,
    priceUSD: 320,
    currentValueUSD: 320,
    status: 'listed',
    imageUrl: '/assets/nft/premium.png',
    sellerAddress: '0x44B1d...89F1',
    creatorRoyaltyBps: 250,
    marketplaceFeeBps: 500,
    verificationHash: '0x4d6f8a0c2e4b6d8f0a8f3c7a2b9e1d4f6a0c5b8e7d2f4a6c8e0b2d4f6a8c0e2b',
    network: 'Polygon Amoy (80002)',
  },
  {
    id: 'nft-standard-003',
    tokenId: '9999',
    name: 'Standard Balance Miner #9999',
    rarity: 'Standard',
    certificationLevel: 'Silver',
    co2Kg: 15.0,
    energySavedKWh: 33.3,
    hoursDisconnected: 42,
    dailyYieldKg: 0.0181,
    dailyYieldUSD: 0.08,
    estimatedROI: 24,
    priceUSD: 75,
    currentValueUSD: 75,
    status: 'listed',
    imageUrl: '/assets/nft/standard.png',
    sellerAddress: '0x12Fa0...77C9',
    creatorRoyaltyBps: 250,
    marketplaceFeeBps: 500,
    verificationHash: '0x0c5b8e7d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a8f3c7a2b9e1d4f6a',
    network: 'Polygon Amoy (80002)',
  },
];

export async function GET() {
  try {
    return NextResponse.json({ success: true, listings: listingsStore });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Error fetching marketplace listings' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, tokenId, buyerAddress } = body;

    if (action === 'buy') {
      const itemIndex = listingsStore.findIndex((item) => item.tokenId === tokenId);
      if (itemIndex === -1) {
        return NextResponse.json({ success: false, error: 'Item not found' }, { status: 404 });
      }

      const item = listingsStore[itemIndex];
      const txHash = `0x${createHash('sha256').update(`BUY:${tokenId}:${buyerAddress || 'USER'}:${Date.now()}`).digest('hex')}`;

      // Mark as sold or remove from marketplace
      const purchasedItem = {
        ...item,
        status: 'active',
        walletOwner: buyerAddress || '0x71C...392A',
        txHash,
        explorerUrl: `https://amoy.polygonscan.com/tx/${txHash}`,
      };

      // Remove from market
      listingsStore = listingsStore.filter((i) => i.tokenId !== tokenId);

      return NextResponse.json({
        success: true,
        purchasedItem,
        txHash,
        message: 'NFT successfully purchased from CarbonMarketplace',
      });
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('[Marketplace POST] Error:', error);
    return NextResponse.json({ success: false, error: 'Marketplace transaction failed' }, { status: 500 });
  }
}
