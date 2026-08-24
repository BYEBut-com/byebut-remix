/**
 * ByeBut Carbon NFT — ABIs y Addresses de los Smart Contracts
 *
 * Las addresses se setean via variables de entorno:
 *   NEXT_PUBLIC_CARBON_NFT_ADDRESS
 *   NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS
 *
 * Si no están configuradas (dev/testnet), se usan placeholders que
 * permiten al dashboard funcionar en modo mock sin romper el build.
 */

// ─── CarbonNFT.sol ABI (funciones principales) ──────────────────────────────

export const carbonNFTAbi = [
  // Read
  {
    name: 'name',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'symbol',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: 'balance', type: 'uint256' }],
  },
  {
    name: 'ownerOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: 'owner', type: 'address' }],
  },
  {
    name: 'tokenURI',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'carbonCredits',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [
      { name: 'co2Grams', type: 'uint256' },
      { name: 'energySavedKWh', type: 'uint256' },
      { name: 'hoursDisconnected', type: 'uint256' },
      { name: 'certificationLevel', type: 'string' },
      { name: 'rarity', type: 'string' },
      { name: 'issuedAt', type: 'uint256' },
      { name: 'expiresAt', type: 'uint256' },
      { name: 'isRetired', type: 'bool' },
      { name: 'tokenUri', type: 'string' },
    ],
  },
  {
    name: 'getYieldRate',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'nextTokenId',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'totalCO2MintedGrams',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'totalCO2RetiredGrams',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  // Write
  {
    name: 'mintCarbonNFT',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'co2Grams', type: 'uint256' },
      { name: 'energySavedKWh', type: 'uint256' },
      { name: 'hoursDisconnected', type: 'uint256' },
      { name: 'certificationLevel', type: 'string' },
      { name: 'rarity', type: 'string' },
      { name: 'uri', type: 'string' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'retireCarbonNFT',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    name: 'transferFrom',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
    ],
    outputs: [],
  },
  // Events
  {
    name: 'Transfer',
    type: 'event',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'to', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
    ],
  },
  {
    name: 'Minted',
    type: 'event',
    inputs: [
      { name: 'to', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
      { name: 'co2Grams', type: 'uint256', indexed: false },
      { name: 'rarity', type: 'string', indexed: false },
    ],
  },
  {
    name: 'Retired',
    type: 'event',
    inputs: [
      { name: 'owner', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
      { name: 'co2Grams', type: 'uint256', indexed: false },
      { name: 'timestamp', type: 'uint256', indexed: false },
    ],
  },
] as const;

// ─── CarbonMarketplace.sol ABI ───────────────────────────────────────────────

export const carbonMarketplaceAbi = [
  // Read
  {
    name: 'listings',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [
      { name: 'seller', type: 'address' },
      { name: 'price', type: 'uint256' },
      { name: 'isActive', type: 'bool' },
    ],
  },
  {
    name: 'marketplaceFee',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  // Write
  {
    name: 'listNFT',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenId', type: 'uint256' },
      { name: 'price', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    name: 'buyNFT',
    type: 'function',
    stateMutability: 'payable',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'cancelListing',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'updatePrice',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenId', type: 'uint256' },
      { name: 'newPrice', type: 'uint256' },
    ],
    outputs: [],
  },
  // Events
  {
    name: 'Listed',
    type: 'event',
    inputs: [
      { name: 'seller', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
      { name: 'price', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'Sold',
    type: 'event',
    inputs: [
      { name: 'buyer', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
      { name: 'price', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'Cancelled',
    type: 'event',
    inputs: [
      { name: 'seller', type: 'address', indexed: true },
      { name: 'tokenId', type: 'uint256', indexed: true },
    ],
  },
] as const;

// ─── Contract Addresses ──────────────────────────────────────────────────────

/** Dirección del CarbonNFT en cada red */
export const CARBON_NFT_ADDRESS: Record<number, `0x${string}`> = {
  // Polygon Mainnet (137)
  137: (process.env.NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET ?? '0x0000000000000000000000000000000000000000') as `0x${string}`,
  // Polygon Amoy Testnet (80002)
  80002: (process.env.NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET ?? '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

/** Dirección del CarbonMarketplace en cada red */
export const CARBON_MARKETPLACE_ADDRESS: Record<number, `0x${string}`> = {
  137: (process.env.NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET ?? '0x0000000000000000000000000000000000000000') as `0x${string}`,
  80002: (process.env.NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET ?? '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

/** Devuelve si una address de contrato es válida (no es el placeholder) */
export function isContractDeployed(address: `0x${string}`): boolean {
  return address !== '0x0000000000000000000000000000000000000000';
}
