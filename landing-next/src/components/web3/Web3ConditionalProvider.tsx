'use client';

/**
 * Web3ConditionalProvider — Carga Web3 solo cuando NEXT_PUBLIC_ENABLE_WEB3=true
 *
 * En producción (byebut.com) renderiza solo {children} sin ningún código Web3.
 * En desarrollo local, importa dinámicamente Web3Providers para evitar que
 * el bundler incluya wagmi/rainbowkit/viem en el bundle de producción.
 */

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

const isWeb3Enabled = process.env.NEXT_PUBLIC_ENABLE_WEB3 === 'true';

// Solo importar Web3Providers cuando está habilitado — dynamic() hace tree-shaking real
const Web3Providers = isWeb3Enabled
  ? dynamic(() => import('@/app/web3-providers').then((mod) => mod.Web3Providers), {
      ssr: false,
      loading: () => null,
    })
  : null;

interface Web3ConditionalProviderProps {
  children: ReactNode;
}

export function Web3ConditionalProvider({ children }: Web3ConditionalProviderProps) {
  if (!Web3Providers) {
    return <>{children}</>;
  }

  return <Web3Providers>{children}</Web3Providers>;
}
