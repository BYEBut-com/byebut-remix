'use client';

import { useQuery, useMutation } from '@tanstack/react-query';
import { authenticatedFetch } from '@/lib/api';

export type PredictionEngine =
  | 'code-analysis'
  | 'predictions'
  | 'insights'
  | 'workflow'
  | 'creativity'
  | 'technology'
  | 'market';

export interface PredictionEngineStatus {
  engine_id: PredictionEngine;
  name: string;
  status: 'idle' | 'running' | 'success' | 'error';
  progress: number; // 0-100
  last_run?: string;
  next_run?: string;
  error?: string;
}

export interface PredictionsResponse {
  engines: PredictionEngineStatus[];
  total_engines: number;
}

/**
 * Hook para gestionar los 7 motores de predicción del Rust Sidecar
 *
 * - Conecta a GET /api/v1/predictions/engines
 * - Permite ejecutar motores con POST /api/v1/predictions/analyze
 * - Actualiza estado en tiempo real vía WebSocket (opcional)
 */
export const usePredictions = () => {
  // Query para obtener estado de motores
  const enginesQuery = useQuery<PredictionsResponse, Error>({
    queryKey: ['predictions', 'engines'],
    queryFn: async () => {
      const res = await authenticatedFetch('/api/v1/predictions/engines');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    refetchInterval: 5000, // Refetch cada 5 segundos
    refetchOnWindowFocus: true,
  });

  // Mutation para ejecutar un motor
  const runEngineMutation = useMutation<
    { engine_id: PredictionEngine; status: string; started_at: string },
    Error,
    { engine_id: PredictionEngine }
  >({
    mutationFn: async ({ engine_id }) => {
      const res = await authenticatedFetch('/api/v1/predictions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine_id }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    onSuccess: () => {
      // Refetch engines después de ejecutar uno
      enginesQuery.refetch();
    },
  });

  return {
    engines: enginesQuery.data?.engines ?? [],
    totalEngines: enginesQuery.data?.total_engines ?? 0,
    isLoading: enginesQuery.isLoading,
    isError: enginesQuery.isError,
    error: enginesQuery.error,
    refetch: enginesQuery.refetch,
    runEngine: runEngineMutation.mutate,
    isRunningEngine: runEngineMutation.isPending,
    runEngineError: runEngineMutation.error,
  };
};

/**
 * Hook para WebSocket real-time (opcional, para futuras mejoras)
 */
export const usePredictionsWebSocket = () => {
  // TODO: Implementar WS a puerto 8080 del Rust Sidecar
  // Esto permitirá actualizaciones en tiempo real sin polling
};
