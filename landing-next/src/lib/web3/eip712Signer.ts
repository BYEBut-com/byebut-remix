import { privateKeyToAccount } from 'viem/accounts';

export const POLYGON_AMOY_CHAIN_ID = 80002;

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
  chainId: number = POLYGON_AMOY_CHAIN_ID,
  payload: MintRequestPayload
): Promise<{ signature: `0x${string}`; notaryAddress: `0x${string}` }> {
  const privateKey = process.env.NFT_NOTARY_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('NFT_NOTARY_SIGNER_NOT_CONFIGURED');
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
    throw new Error('NFT_NOTARY_PRIVATE_KEY_INVALID');
  }

  const notaryAccount = privateKeyToAccount(privateKey as `0x${string}`);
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

  return { signature, notaryAddress: notaryAccount.address };
}
