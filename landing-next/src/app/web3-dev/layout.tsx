import type { ReactNode } from 'react';
import { Web3Providers } from '@/app/web3-providers';

/**
 * Layout de /web3-dev — monta el stack Wagmi/RainbowKit solo en esta ruta.
 * Antes vivía en el layout raíz y todas las páginas (incluida la landing)
 * descargaban ~860KB de wallet providers.
 */
export default function Web3DevLayout({ children }: { children: ReactNode }) {
  return <Web3Providers>{children}</Web3Providers>;
}
