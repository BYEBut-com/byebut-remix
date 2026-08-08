'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useState } from 'react';

export function ReactQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Tiempo antes de considerar data como "stale"
            staleTime: 5 * 60 * 1000, // 5 minutos
            // Tiempo de cache en background
            gcTime: 10 * 60 * 1000, // 10 minutos
            // Reintentos inteligentes
            retry: (failureCount, error) => {
              // No reintentar en errores 4xx
              if (error instanceof Error && error.message.includes('401')) return false;
              if (error instanceof Error && error.message.includes('403')) return false;
              if (error instanceof Error && error.message.includes('404')) return false;
              return failureCount < 2;
            },
            // Refetch solo cuando window gana focus (útil para datos que cambian frecuentemente)
            refetchOnWindowFocus: false,
            // Refetch al reconectar
            refetchOnReconnect: true,
            // Refetch al montar el componente
            refetchOnMount: false,
          },
          mutations: {
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
