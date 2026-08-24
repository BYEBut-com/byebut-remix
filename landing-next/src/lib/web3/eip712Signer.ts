import { privateKeyToAccount } from 'viem/accounts';
import { polygonAmoy } from 'viem/chains';

// Standard Notary Signing Key for ByeBut PoD Protocol (Can be set via env var)
const NOTARY_PRIVATE_KEY = (process.env.NFT_NOTARY_PRIVATE_KEY ||
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80') as `0x${string}`;

export const notaryAccount = privateKeyToAccount(NOTARY_PRIVATE_KEY);

export const EIP712_TYPES = {
  MintRequest: [
    { name: 'to', type: 'address' },
    { name: 'co2Grams', type: 'uint256' },
    { name: 'energySavedKWh', type: 'uint256' },
    { name: 'hoursDisconnected', type: 'uint256' },
    { name: 'certificationLevel', type: 'string' },
    { name: 'rarity', type: 'string' },
    { name: 'tokenUri', type: 'string' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
  ],
} as const;

export interface MintRequestPayload {
  to: `0x${string}`;
  co2Grams: bigint;
  energySavedKWh: bigint;
  hoursDisconnected: bigint;
  certificationLevel: string;
  rarity: string;
  tokenUri: string;
  nonce: bigint;
  deadline: bigint;
}

/**
 * Generate EIP-712 Cryptographic Signature for Carbon NFT Minting
 */
export async function signCarbonNFTMint(
  verifyingContract: `0x${string}`,
  chainId: number = polygonAmoy.id,
  payload: MintRequestPayload
): Promise<`0x${string}`> {
  const domain = {
    name: 'ByeBut Carbon Miner',
    version: '1',
    chainId: BigInt(chainId),
    verifyingContract,
  } as const;

  const signature = await notaryAccount.signTypedData({
    domain,
    types: EIP712_TYPES,
    primaryType: 'MintRequest',
    message: payload,
  });

  return signature;
}
