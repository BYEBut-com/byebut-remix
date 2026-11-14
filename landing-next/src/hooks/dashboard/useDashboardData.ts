'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export interface UseDashboardDataOptions<T> {
  expressEndpoint: string;
  sidecarFallbackUrl?: string;
  initialData?: T;
  revalidateIntervalMs?: number;
}

export interface UseDashboardDataReturn<T> {
  data: T;
  loading: boolean;
  error: string | null;
  source: 'express' | 'sidecar' | 'cache' | null;
  refetch: () => Promise<void>;
}

export function useDashboardData<T>({
  expressEndpoint,
  sidecarFallbackUrl,
  initialData = null as unknown as T,
  revalidateIntervalMs,
}: UseDashboardDataOptions<T>): UseDashboardDataReturn<T> {
  const [data, setData] = useState<T>(initialData);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<'express' | 'sidecar' | 'cache' | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchData = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);

    // Same-origin por defecto: las rutas /api/v1/* las reescribe Next.js hacia
    // Express, así las cookies de sesión viajan automáticamente. Solo usar
    // NEXT_PUBLIC_BACKEND_URL si se quiere apuntar a otro backend explícito.
    const expressBase = process.env.NEXT_PUBLIC_BACKEND_URL || '';

    try {
      // 1. Intentar Express backend
      let response = await fetch(`${expressBase}${expressEndpoint}`, {
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      }).catch(() => null);

      if (response && response.ok) {
        const json = await response.json();
        setData(json);
        setSource('express');
        setLoading(false);
        return;
      }

      // 2. Si falla Express, intentar fallback al Rust Sidecar directamente
      if (sidecarFallbackUrl) {
        response = await fetch(sidecarFallbackUrl, {
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
        }).catch(() => null);

        if (response && response.ok) {
          const json = await response.json();
          setData(json);
          setSource('sidecar');
          setLoading(false);
          return;
        }
      }

      throw new Error(`Fallo de conexión en ${expressEndpoint} y fallback agotado.`);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Error desconocido de conexión');
      setLoading(false);
    }
  }, [expressEndpoint, sidecarFallbackUrl]);

  useEffect(() => {
    void fetchData();

    if (revalidateIntervalMs && revalidateIntervalMs > 0) {
      const interval = setInterval(() => {
        void fetchData();
      }, revalidateIntervalMs);
      return () => clearInterval(interval);
    }

    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [fetchData, revalidateIntervalMs]);

  return { data, loading, error, source, refetch: fetchData };
}
export default useDashboardData;
