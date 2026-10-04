/**
 * ByeBut Carbon NFT — Wagmi Web3 Configuration
 *
 * Soporta:
 *  - Polygon Mainnet (para producción)
 *  - Polygon Amoy Testnet (para desarrollo/testing, reemplaza a Mumbai)
 *
 * Wallets: MetaMask, Coinbase Wallet, WalletConnect
 */

import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { polygon, polygonAmoy } from 'wagmi/chains';

const isProd = process.env.NODE_ENV === 'production';

export const wagmiConfig = getDefaultConfig({
  appName: 'ByeBut Carbon NFT',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '4a5a54881d3c5d7a5b6f54ae4a1c834c',
  chains: isProd
    ? [polygon]
    : [polygonAmoy, polygon],
  ssr: true,
});

/** Chain IDs que soportamos */
export const SUPPORTED_CHAIN_IDS = isProd
  ? [polygon.id]
  : [polygonAmoy.id, polygon.id];

/** Chain por defecto para el dropdown de red */
export const DEFAULT_CHAIN = isProd ? polygon : polygonAmoy;
