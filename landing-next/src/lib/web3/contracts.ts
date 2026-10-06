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
    name: 'mintWithSignature',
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
      { name: 'nonce', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
      { name: 'signature', type: 'bytes' },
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
  137: (process.env.NEXT_PUBLIC_CARBON_NFT_ADDRESS_MAINNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
  // Polygon Amoy Testnet (80002)
  80002: (process.env.NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

/** Dirección del CarbonMarketplace en cada red */
export const CARBON_MARKETPLACE_ADDRESS: Record<number, `0x${string}`> = {
  137: (process.env.NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_MAINNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
  80002: (process.env.NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

/** Devuelve si una address de contrato es válida (no es el placeholder) */
export function isContractDeployed(address: `0x${string}`): boolean {
  return address !== '0x0000000000000000000000000000000000000000';
}

// ─── ByeButToken.sol ABI ($BYE ERC-20 + Staking + PoD Mint) ─────────────────

export const byeButTokenAbi = [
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
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    name: 'totalSupply',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'totalBurned',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'totalStaked',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'circulatingSupply',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'pendingRewards',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'remainingDailyMintCapacity',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'stakes',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'startTimestamp', type: 'uint256' },
      { name: 'lockupEnd', type: 'uint256' },
      { name: 'apyBasisPoints', type: 'uint256' },
      { name: 'accruedRewards', type: 'uint256' },
      { name: 'autoCompound', type: 'bool' },
    ],
  },
  // Write
  {
    name: 'mintFromPoD',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'podProofHash', type: 'bytes32' },
      { name: 'sessionId', type: 'string' },
      { name: 'co2Grams', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    name: 'stake',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'lockupDays', type: 'uint256' },
      { name: 'autoCompound', type: 'bool' },
    ],
    outputs: [],
  },
  {
    name: 'claimYield',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    name: 'unstake',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  // Events
  {
    name: 'PoDMint',
    type: 'event',
    inputs: [
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'podProofHash', type: 'bytes32', indexed: false },
      { name: 'sessionId', type: 'string', indexed: false },
      { name: 'co2Grams', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'TransferBurn',
    type: 'event',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'burnedAmount', type: 'uint256', indexed: false },
      { name: 'transferredAmount', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'Staked',
    type: 'event',
    inputs: [
      { name: 'user', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'lockupDays', type: 'uint256', indexed: false },
      { name: 'apyBps', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'YieldClaimed',
    type: 'event',
    inputs: [
      { name: 'user', type: 'address', indexed: true },
      { name: 'rewardsBYE', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'BuybackBurn',
    type: 'event',
    inputs: [
      { name: 'executor', type: 'address', indexed: true },
      { name: 'usdcSpent', type: 'uint256', indexed: false },
      { name: 'byeBurned', type: 'uint256', indexed: false },
    ],
  },
] as const;

// ─── $BYE Token Addresses ────────────────────────────────────────────────────

/** Dirección del ByeButToken ($BYE ERC-20) en cada red */
export const BYE_TOKEN_ADDRESS: Record<number, `0x${string}`> = {
  // Polygon Mainnet (137)
  137: (process.env.NEXT_PUBLIC_BYE_TOKEN_ADDRESS_MAINNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
  // Polygon Amoy Testnet (80002)
  80002: (process.env.NEXT_PUBLIC_BYE_TOKEN_ADDRESS_TESTNET ??
    '0x0000000000000000000000000000000000000000') as `0x${string}`,
};

// ─── Solana SPL Token-2022 Reference ─────────────────────────────────────────

export const SOLANA_BYE_TOKEN = {
  mintAddress: process.env.BYE_TOKEN_MINT || 'BYEtoken1111111111111111111111111111111111111',
  tokenProgram: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // SPL Token-2022
  anchorProgram: process.env.SOLANA_PROGRAM_ID || 'ByeBut1111111111111111111111111111111111111',
  treasury: process.env.SOLANA_TREASURY_ADDRESS || '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
  symbol: '$BYE',
  decimals: 9,
  extensions: [
    'TransferHook (0.5% burn)',
    'Metadata',
    'InterestBearing (3.2-18% APY)',
    'PermanentDelegate',
  ],
};
