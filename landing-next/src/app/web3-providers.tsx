'use client';

/**
 * Web3Providers — Provider raíz para Wagmi + RainbowKit
 *
 * Se monta en el layout para que todos los componentes del dashboard
 * puedan usar useAccount, useReadContract, etc.
 *
 * El QueryClient de RainbowKit/Wagmi es SEPARADO del QueryClient de
 * @tanstack/react-query que ya existe en el proyecto, para evitar
 * colisiones de cache.
 */

import '@rainbow-me/rainbowkit/styles.css';

import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { wagmiConfig } from '@/lib/web3/wagmi.config';

interface Web3ProvidersProps {
  children: React.ReactNode;
}

export function Web3Providers({ children }: Web3ProvidersProps) {
  // QueryClient separado para el stack Web3
  const [web3QueryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000, // 30s para datos blockchain
            gcTime: 5 * 60 * 1000,
            retry: 2,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={web3QueryClient}>
        <RainbowKitProvider
          theme={darkTheme({
            accentColor: '#00c896',
            accentColorForeground: '#0d1117',
            borderRadius: 'large',
            fontStack: 'system',
            overlayBlur: 'small',
          })}
          locale="es-419"
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
