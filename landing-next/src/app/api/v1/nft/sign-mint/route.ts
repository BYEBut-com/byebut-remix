import { NextResponse } from 'next/server';
import { signCarbonNFTMint, notaryAccount } from '@/lib/web3/eip712Signer';
import { CARBON_NFT_ADDRESS } from '@/lib/web3/contracts';
import { polygonAmoy } from 'viem/chains';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { to, co2Kg = 25, hoursDisconnected = 60, customName, chainId = polygonAmoy.id } = body;

    if (!to || !to.startsWith('0x')) {
      return NextResponse.json(
        { success: false, error: 'Valid EVM address required (to)' },
        { status: 400 }
      );
    }

    const co2Grams = BigInt(Math.floor(Number(co2Kg) * 1000));
    const energySavedKWh = BigInt(Math.floor(Number(co2Kg) * 2.22));
    const hours = BigInt(Math.floor(Number(hoursDisconnected)));

    const rarity =
      co2Kg >= 100 ? 'Genesis' : co2Kg >= 50 ? 'Premium' : co2Kg >= 10 ? 'Standard' : 'Starter';
    const certificationLevel = co2Kg >= 50 ? 'Platinum' : co2Kg >= 25 ? 'Gold' : 'Silver';
    const nonce = BigInt(Date.now() * 1000 + Math.floor(Math.random() * 1000));
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600); // 1 hour validity

    const tokenUri = `ipfs://bafybeibyebutpod${nonce}/metadata.json`;
    const contractAddress = CARBON_NFT_ADDRESS[chainId] || CARBON_NFT_ADDRESS[polygonAmoy.id];

    const signature = await signCarbonNFTMint(contractAddress, chainId, {
      to: to as `0x${string}`,
      co2Grams,
      energySavedKWh,
      hoursDisconnected: hours,
      certificationLevel,
      rarity,
      tokenUri,
      nonce,
      deadline,
    });

    return NextResponse.json({
      success: true,
      data: {
        to,
        co2Grams: co2Grams.toString(),
        energySavedKWh: energySavedKWh.toString(),
        hoursDisconnected: hours.toString(),
        certificationLevel,
        rarity,
        tokenUri,
        nonce: nonce.toString(),
        deadline: deadline.toString(),
        signature,
        notaryAddress: notaryAccount.address,
        chainId,
        contractAddress,
      },
    });
  } catch (error: any) {
    console.error('[SignMint] Error signing mint request:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Signing failed' },
      { status: 500 }
    );
  }
}
