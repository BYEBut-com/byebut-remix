import type { ReactNode } from 'react';
import { Web3Providers } from '@/app/web3-providers';

/**
 * Layout de /dashboard/nft — monta el stack Wagmi/RainbowKit solo en esta ruta.
 */
export default function NftLayout({ children }: { children: ReactNode }) {
  return <Web3Providers>{children}</Web3Providers>;
}
