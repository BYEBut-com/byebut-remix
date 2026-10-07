'use client';

import { useState, useEffect, useCallback } from 'react';

export interface EsgReport {
  is_simulated: boolean;
  data_mode: 'simulated' | 'sandbox' | 'live' | 'unknown';
  esg_score: number;
  esg_rating: string;
  total_co2_saved_tonnes: number;
  total_kwh_avoided: number;
  equivalent_trees: number;
  merkle_root: string;
  events_verified: number;
  key_achievements: string[];
  is_auditable: boolean;
  report_hash: string;
  generated_at: string;
}

interface UseEsgDataReturn {
  data: EsgReport | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useEsgData(): UseEsgDataReturn {
  const [data, setData] = useState<EsgReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3002';
      const rustSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';
      
      let res = await fetch(`${backendUrl}/api/v1/esg/report/demo`, {
        headers: { 'Content-Type': 'application/json' },
      }).catch(() => null);

      if (!res || !res.ok) {
        // Fallback directo a Rust Sidecar
        res = await fetch(`${rustSidecarUrl}/api/v1/esg/demo`, {
          headers: { 'Content-Type': 'application/json' },
        }).catch(() => null);
      }

      if (!res || !res.ok) {
        throw new Error(`HTTP ${res?.status ?? 503}: No se pudo conectar al servicio ESG`);
      }
      const result: EsgReport = await res.json();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
