'use client';

/**
 * Web3ConditionalProvider — Provider condicional para Wagmi + RainbowKit
 *
 * Optimizado para rendimiento:
 * - Carga dinámica (code splitting) del stack Web3.
 * - Evita descargar e inicializar Wagmi/RainbowKit/Viem en rutas internas como /ide.
 */

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';

// ssr:false NO se usa acá: al envolver {children}, dejaba TODO el árbol
// de la página como client-only (shell HTML vacío, SEO muerto).
// Con ssr habilitado el provider se renderiza en servidor y el chunk
// Web3 se sigue code-splitting.
const DynamicWeb3Providers = dynamic(
  () => import('@/app/web3-providers').then((mod) => mod.Web3Providers)
);

interface Web3ConditionalProviderProps {
  children: ReactNode;
}

export function Web3ConditionalProvider({ children }: Web3ConditionalProviderProps) {
  const pathname = usePathname();

  // En rutas internas del IDE (/ide), no montar el stack Web3 para maximizar rendimiento y reducir TBT
  if (pathname?.startsWith('/ide')) {
    return <>{children}</>;
  }

  return <DynamicWeb3Providers>{children}</DynamicWeb3Providers>;
}
