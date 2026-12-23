'use client';

import { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';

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
  message?: string;
  served_from?: string;
}

export interface EsgCertificate {
  id: string;
  co2_claimed_g: number;
  co2_claimed_kg: number;
  merkle_proof: string;
  period: string;
  region: string;
  issued_date: string;
  valid_until: string;
  data_sources: Record<string, string>;
  records_sampled: number;
}

interface UseEsgDataReturn {
  data: EsgReport | null;
  certificates: EsgCertificate[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useEsgData(): UseEsgDataReturn {
  const [data, setData] = useState<EsgReport | null>(null);
  const [certificates, setCertificates] = useState<EsgCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rustSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

      // Fetch ESG demo report — path relativo: el rewrite de Next resuelve
      // el backend (antes hardcodeaba NEXT_PUBLIC_BACKEND_URL || :3102).
      let res = await authenticatedFetch(buildApiUrl('/api/v1/esg/report/demo'), {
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

      // Try to fetch certificates (non-blocking, requires auth).
      // authenticatedFetch adjunta Bearer — credentials:'include' solo no
      // alcanzaba porque la cookie byebut_session vive en el dominio del API.
      try {
        const certRes = await authenticatedFetch('/api/v1/esg/certificates').catch(() => null);
        if (certRes?.ok) {
          const certData = await certRes.json();
          setCertificates(certData.certificates || []);
        }
      } catch {
        // Certificates are optional — ignore auth failures silently
      }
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

  return { data, certificates, loading, error, refetch: fetchData };
}
