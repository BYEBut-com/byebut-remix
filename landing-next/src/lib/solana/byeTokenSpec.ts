/**
 * ByeBut $BYE Token — SPL Token-2022 Specification & On-Chain Tokenomics
 *
 * ⚠️ ESTADO: documento de SPEC/diseño. El token NO está deployado —
 * `mintAddress`, `mintAuthority`, `freezeAuthority` y `treasuryAddress`
 * son placeholders o defaults de entorno. No afirmar en UI/docs que
 * existe un token $BYE on-chain hasta que haya un deploy real.
 *
 * ┌────────────────────────────────────────────────────────────────────────────────┐
 * │                      TOKEN $BYE — SOLANA SPL TOKEN-2022                       │
 * │                                                                               │
 * │  Standard:        SPL Token-2022 (Token Extensions Program)                   │
 * │  Symbol:          $BYE                                                        │
 * │  Decimals:        9 (estándar Solana)                                         │
 * │  Max Supply:      1,000,000,000 (1 Billion $BYE)                              │
 * │  Network:         Solana Mainnet-Beta (330ms slots, Firedancer-ready)          │
 * │                                                                               │
 * │  Extensions:                                                                  │
 * │   • Transfer Hook  → Burn 0.5% en cada transferencia (deflacionario)          │
 * │   • Metadata        → On-chain name, symbol, URI, updateable                  │
 * │   • Permanent Delegate → Treasury puede reclamar tokens abandonados           │
 * │   • Interest-Bearing → Base 3.2% APY para stakers PoD verificados             │
 * │                                                                               │
 * │  Minting Authority: Solo el programa ByeBut PoD Verifier                      │
 * │  Freeze Authority:  ByeBut Multisig 3/5 (Seguridad de emergencia)             │
 * └────────────────────────────────────────────────────────────────────────────────┘
 */

import { createHash } from 'crypto';

// ═══════════════════════════════════════════════════════════════
// 1. TOKEN CONSTANTS
// ═══════════════════════════════════════════════════════════════

export const BYE_TOKEN_CONFIG = {
  name: 'ByeBut Digital Wellness Token',
  symbol: '$BYE',
  decimals: 9,
  maxSupply: 1_000_000_000, // 1B tokens
  initialCirculating: 0, // 100% earned via PoD (NO PRE-MINE)
  logo: 'https://www.byebut.com/assets/bye-token-logo.png',
  website: 'https://www.byebut.com',
  description:
    'Utility token earned through verified Proof of Disconnect (PoD) — the digital wellness standard.',

  // SPL Token-2022 Program ID
  tokenProgramId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',

  // Token Mint Address (devnet placeholder — production via Anchor deploy)
  mintAddress: process.env.BYE_TOKEN_MINT || 'BYEtoken1111111111111111111111111111111111111',

  // Authorities
  mintAuthority: process.env.SOLANA_POD_VERIFIER || 'ByeButPoDVerifier11111111111111111111111111',
  freezeAuthority: process.env.SOLANA_MULTISIG || 'ByeButMultisig3of511111111111111111111111111',
  treasuryAddress:
    process.env.SOLANA_TREASURY_ADDRESS || '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',

  // Token-2022 Extensions
  extensions: {
    transferHook: {
      enabled: true,
      burnRatePerTransfer: 0.005, // 0.5% burn por transferencia
      programId: 'ByeButTransferHook11111111111111111111111111',
    },
    metadata: {
      enabled: true,
      updateAuthority: 'ByeButMultisig3of511111111111111111111111111',
    },
    interestBearing: {
      enabled: true,
      baseRateAPY: 3.2, // 3.2% APY base para stakers PoD
      maxRateAPY: 12.0, // 12% APY máximo para Genesis Miners
    },
    permanentDelegate: {
      enabled: true,
      delegate: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    },
  },
} as const;

// ═══════════════════════════════════════════════════════════════
// 2. TOKENOMICS — DISTRIBUCIÓN SIN PRE-MINE (CERO HUMO)
// ═══════════════════════════════════════════════════════════════

export const BYE_TOKENOMICS = {
  totalSupply: 1_000_000_000,

  allocation: {
    // 55% — Minería PoD (Proof of Disconnect)
    podMining: {
      percentage: 55,
      tokens: 550_000_000,
      description:
        'Distribuido a usuarios que verifican desconexión de pantallas y ahorro energético.',
      vestingSchedule: 'Emitido dinámicamente según CO₂ evitado. Sin pre-mine.',
      dailyEmissionCap: 150_000, // Máximo 150K $BYE/día
    },

    // 15% — Tesorería del Ecosistema
    ecosystemTreasury: {
      percentage: 15,
      tokens: 150_000_000,
      description: 'Fondo del ecosistema para partnerships, grants, y desarrollo.',
      vestingSchedule: 'Liberación lineal 36 meses con cliff de 6 meses.',
      lockupMonths: 36,
      cliffMonths: 6,
    },

    // 10% — Equipo & Fundadores
    teamFounders: {
      percentage: 10,
      tokens: 100_000_000,
      description: 'Equipo fundador con vesting estricto alineado al proyecto.',
      vestingSchedule: 'Cliff 12 meses, luego liberación lineal 36 meses.',
      lockupMonths: 48,
      cliffMonths: 12,
    },

    // 10% — Programa Buy-Back & Burn
    buybackBurn: {
      percentage: 10,
      tokens: 100_000_000,
      description: '30% de los ingresos B2B se destinan a comprar $BYE del mercado y quemarlos.',
      mechanism: 'Automated buy-back via Jupiter DEX + SPL burn instruction.',
      revenueSharePercentage: 30,
    },

    // 5% — Liquidez Inicial (DEX Pool)
    initialLiquidity: {
      percentage: 5,
      tokens: 50_000_000,
      description: 'Pool de liquidez en Raydium/Orca para par $BYE/USDC.',
      lockupMonths: 24,
      dex: ['Raydium', 'Orca', 'Jupiter'],
    },

    // 5% — Programa de Referidos & Community Rewards
    communityRewards: {
      percentage: 5,
      tokens: 50_000_000,
      description: 'Incentivos para referidos, embajadores y early adopters.',
      vestingSchedule: 'Emitido por milestones de crecimiento.',
    },
  },

  // Mecanismos deflacionarios
  deflationaryMechanics: {
    transferBurn: {
      rate: 0.005, // 0.5% por cada transferencia
      description: 'Burn automático del 0.5% en cada transferencia vía Transfer Hook.',
    },
    buybackBurn: {
      revenueShare: 0.3, // 30% de ingresos enterprise
      frequency: 'Semanal (cada viernes, 00:00 UTC)',
      executor: 'ByeBut Treasury Multisig 3/5',
    },
    epochBurn: {
      description: 'Quema adicional al cierre de cada época de Solana (~2-3 días).',
      burnPercentageOfTreasury: 0.001, // 0.1% del treasury por época
    },
  },
} as const;

// ═══════════════════════════════════════════════════════════════
// 3. PoD MINTING RULES — CÓMO SE GANAN $BYE
// ═══════════════════════════════════════════════════════════════

export interface PoDMintingEvent {
  walletAddress: string;
  sessionId: string;
  minutesDisconnected: number;
  co2AvoidedKg: number;
  energySavedWh: number;
  minerRarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis';
  byeTokensEarned: number;
  mintSignature: string;
  epochSlot: number;
}

/**
 * Calcula la cantidad de $BYE a mintear basado en la sesión PoD verificada.
 *
 * Fórmula:
 *   BASE = CO₂_kg × 10 $BYE/kg
 *   MULTIPLIER = Rarity Bonus (1x → 4x)
 *   STREAK_BONUS = +5% por día consecutivo (máx +50%)
 *   TOTAL = BASE × MULTIPLIER × (1 + STREAK_BONUS)
 */
export function calculatePoDMintAmount(params: {
  co2AvoidedKg: number;
  minerRarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis';
  consecutiveDaysStreak: number;
}): number {
  const BASE_RATE = 10; // 10 $BYE por kg de CO₂ evitado

  const rarityMultipliers: Record<string, number> = {
    Starter: 1.0,
    Standard: 1.5,
    Premium: 2.5,
    Genesis: 4.0,
  };

  const multiplier = rarityMultipliers[params.minerRarity] || 1.0;
  const streakBonus = Math.min(params.consecutiveDaysStreak * 0.05, 0.5); // +5%/día, máx 50%

  const tokens = params.co2AvoidedKg * BASE_RATE * multiplier * (1 + streakBonus);

  // Cap diario por sesión: 1,500 $BYE
  return Math.min(Number(tokens.toFixed(2)), 1500);
}

/**
 * Genera un HASH de autorización de minteo para la spec/simulación.
 * ⚠️ NO es una firma: es sha256 sobre datos públicos — cualquiera puede
 * computarlo. No autoriza nada on-chain (no hay programa desplegado).
 * Solo el programa PoD Verifier (on-chain, futuro) podría ejecutar la
 * instrucción `mintFromPoD` real.
 */
export function generateMintAuthorization(params: {
  walletAddress: string;
  byeAmount: number;
  sessionId: string;
  timestamp: number;
}): string {
  const payload = [
    'BYE-MINT-AUTH-V1',
    params.walletAddress,
    params.byeAmount.toFixed(9),
    params.sessionId,
    params.timestamp,
    BYE_TOKEN_CONFIG.mintAuthority,
  ].join(':');

  return `0x${createHash('sha256').update(payload).digest('hex')}`;
}

// ═══════════════════════════════════════════════════════════════
// 4. STAKING — YIELD POR MANTENER $BYE + MINER ACTIVO
// ═══════════════════════════════════════════════════════════════

export interface StakingPosition {
  walletAddress: string;
  stakedBYE: number;
  minerAssetId: string;
  minerRarity: string;
  apyRate: number;
  dailyYieldBYE: number;
  dailyYieldUSD: number;
  accruedBYE: number;
  accruedUSD: number;
  stakedSince: string;
  lockupEndDate: string | null;
  autoCompound: boolean;
}

/**
 * Calcula el APY de staking dinámico basado en la rareza del miner y el monto stakeado.
 */
export function calculateStakingAPY(params: {
  minerRarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis';
  stakedBYE: number;
}): number {
  const baseAPY: Record<string, number> = {
    Starter: 3.2,
    Standard: 5.0,
    Premium: 8.0,
    Genesis: 12.0,
  };

  let apy = baseAPY[params.minerRarity] || 3.2;

  // Bonus por volumen stakeado
  if (params.stakedBYE >= 10_000) apy += 1.0;
  if (params.stakedBYE >= 50_000) apy += 1.5;
  if (params.stakedBYE >= 100_000) apy += 2.0;

  return Math.min(apy, 18.0); // Cap de 18% APY máximo
}

// ═══════════════════════════════════════════════════════════════
// 5. ANCHOR PROGRAM INTERFACE (IDL SUMMARY)
// ═══════════════════════════════════════════════════════════════

/**
 * Resumen del programa Anchor que se deployaría en Solana Mainnet.
 * Instrucciones principales:
 */
export const BYEBUT_ANCHOR_IDL_SUMMARY = {
  programName: 'byebut_pod_token',
  version: '1.0.0',
  instructions: [
    {
      name: 'initializeToken',
      description: 'Inicializa el token $BYE con extensiones Token-2022.',
      accounts: [
        'mintAccount',
        'mintAuthority',
        'metadataAccount',
        'transferHookProgram',
        'tokenProgram',
        'systemProgram',
      ],
      args: [
        { name: 'name', type: 'string' },
        { name: 'symbol', type: 'string' },
        { name: 'uri', type: 'string' },
        { name: 'decimals', type: 'u8' },
      ],
    },
    {
      name: 'mintFromPoD',
      description: 'Mintea $BYE a un usuario tras verificar su Proof of Disconnect on-chain.',
      accounts: [
        'mintAccount',
        'recipientTokenAccount',
        'podVerifierAuthority',
        'clock',
        'tokenProgram',
      ],
      args: [
        { name: 'amount', type: 'u64' },
        { name: 'podProofHash', type: '[u8; 32]' },
        { name: 'sessionId', type: 'string' },
        { name: 'co2Grams', type: 'u64' },
      ],
    },
    {
      name: 'stakeForYield',
      description: 'Stakea $BYE vinculado a un miner cNFT para recibir yield pasivo.',
      accounts: ['userTokenAccount', 'stakingVault', 'minerAsset', 'clock', 'tokenProgram'],
      args: [
        { name: 'amount', type: 'u64' },
        { name: 'lockupDays', type: 'u16' },
        { name: 'autoCompound', type: 'bool' },
      ],
    },
    {
      name: 'claimYield',
      description: 'Reclama yield acumulado de staking y minería PoD.',
      accounts: ['userTokenAccount', 'stakingVault', 'treasuryAccount', 'clock', 'tokenProgram'],
      args: [],
    },
    {
      name: 'burnFromTransferHook',
      description: 'Hook ejecutado automáticamente en cada transferencia para quemar 0.5%.',
      accounts: [
        'sourceAccount',
        'destinationAccount',
        'mintAccount',
        'burnAuthority',
        'tokenProgram',
      ],
      args: [{ name: 'transferAmount', type: 'u64' }],
    },
    {
      name: 'executeBuybackBurn',
      description: 'Ejecuta buy-back semanal con fondos del treasury y quema los tokens.',
      accounts: [
        'treasuryTokenAccount',
        'mintAccount',
        'burnAuthority',
        'jupiterSwapProgram',
        'tokenProgram',
      ],
      args: [{ name: 'usdcAmount', type: 'u64' }],
    },
  ],
  accounts: [
    {
      name: 'PoDSession',
      fields: [
        { name: 'authority', type: 'publicKey' },
        { name: 'sessionId', type: 'string' },
        { name: 'co2Grams', type: 'u64' },
        { name: 'byeMinted', type: 'u64' },
        { name: 'proofHash', type: '[u8; 32]' },
        { name: 'timestamp', type: 'i64' },
        { name: 'isVerified', type: 'bool' },
      ],
    },
    {
      name: 'StakingVault',
      fields: [
        { name: 'owner', type: 'publicKey' },
        { name: 'stakedAmount', type: 'u64' },
        { name: 'minerAssetId', type: 'publicKey' },
        { name: 'apyBasisPoints', type: 'u16' },
        { name: 'lockupEnd', type: 'i64' },
        { name: 'accruedYield', type: 'u64' },
        { name: 'autoCompound', type: 'bool' },
        { name: 'lastClaimSlot', type: 'u64' },
      ],
    },
  ],
  errors: [
    {
      code: 6000,
      name: 'InvalidPoDProof',
      msg: 'The Proof of Disconnect hash is invalid or already used.',
    },
    {
      code: 6001,
      name: 'DailyMintCapExceeded',
      msg: 'Daily $BYE mint cap (150,000) has been reached.',
    },
    { code: 6002, name: 'UnauthorizedMinter', msg: 'Only the PoD Verifier can mint $BYE tokens.' },
    { code: 6003, name: 'StakingLockupActive', msg: 'Staking lockup period has not ended yet.' },
    { code: 6004, name: 'InsufficientStakeBalance', msg: 'Insufficient $BYE balance for staking.' },
    { code: 6005, name: 'MaxAPYExceeded', msg: 'Calculated APY exceeds the protocol max (18%).' },
  ],
} as const;
