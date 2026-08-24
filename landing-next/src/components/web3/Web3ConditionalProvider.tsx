'use client';

/**
 * Web3ConditionalProvider — Provider para Wagmi + RainbowKit
 *
 * Monta el stack Web3 en el árbol React con soporte SSR completo.
 */

import type { ReactNode } from 'react';
import { Web3Providers } from '@/app/web3-providers';

interface Web3ConditionalProviderProps {
  children: ReactNode;
}

export function Web3ConditionalProvider({ children }: Web3ConditionalProviderProps) {
  return <Web3Providers>{children}</Web3Providers>;
}
