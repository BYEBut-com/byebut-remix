'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sector, SectorData, DASHBOARD_CONFIGS } from '@/types/sector-shared';

interface UseSectorDataOptions {
  sector: Sector;
  entityId?: string;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

interface UseSectorDataReturn<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  config: (typeof DASHBOARD_CONFIGS)[Sector];
}

/**
 * Hook personalizado para obtener datos de cualquier sector
 * Soporta fetching desde Rust sidecar o Express backend
 */
export function useSectorData<T extends SectorData>({
  sector,
  entityId = 'default',
  autoRefresh = false,
  refreshInterval = 30000,
}: UseSectorDataOptions): UseSectorDataReturn<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Intentar primero con Rust sidecar
      const rustUrl = `http://localhost:8080/api/dashboard/${sector}/${entityId}`;
      const rustResponse = await fetch(rustUrl);

      if (rustResponse.ok) {
        const rustData = await rustResponse.json();
        setData(rustData as T);
        setLoading(false);
        return;
      }
    } catch (rustError) {
      console.warn(`Rust sidecar unavailable for ${sector}:`, rustError);
    }

    try {
      // Fallback a Express backend
      const expressUrl = `/api/v1/dashboard/${sector}/${entityId}`;
      const expressResponse = await fetch(expressUrl);

      if (expressResponse.ok) {
        const expressData = await expressResponse.json();
        setData(expressData as T);
        setLoading(false);
        return;
      }
    } catch (expressError) {
      console.warn(`Express backend unavailable for ${sector}:`, expressError);
    }

    // Si ambos fallan, usar datos mock (se maneja en cada dashboard específico)
    setError(`No se pudo conectar a los servicios para ${sector}`);
    setLoading(false);
  }, [sector, entityId]);

  useEffect(() => {
    fetchData();

    if (autoRefresh) {
      const interval = setInterval(fetchData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [fetchData, autoRefresh, refreshInterval]);

  return {
    data,
    loading,
    error,
    refresh: fetchData,
    config: DASHBOARD_CONFIGS[sector],
  };
}

/**
 * Hook específico para métricas de energía (común a todos los sectores)
 */
export function useEnergyMetrics(sector: Sector, entityId?: string) {
  const { data, loading, error, refresh } = useSectorData({
    sector,
    entityId,
    autoRefresh: true,
  });

  // Extraer métricas de energía de los datos del sector
  const energyMetrics = data
    ? {
        kwhSaved: (data as any).energySavings?.kwhSaved || (data as any).energy?.kwhSaved || 0,
        co2Avoided:
          (data as any).energySavings?.co2Avoided || (data as any).energy?.co2Avoided || 0,
        costSavings:
          (data as any).energySavings?.costSavings || (data as any).energy?.costSavings || 0,
      }
    : null;

  return { energyMetrics, loading, error, refresh };
}

/**
 * Hook específico para métricas ESG (común a 7/8 sectores)
 */
export function useESGMetrics(sector: Sector, entityId?: string) {
  const { data, loading, error, refresh } = useSectorData({
    sector,
    entityId,
    autoRefresh: false,
  });

  const esgMetrics = data
    ? {
        score: (data as any).esg?.score || (data as any).esgReporting?.esgScore || 0,
        carbonFootprint:
          (data as any).esg?.carbonFootprint || (data as any).esgReporting?.carbonFootprint || 0,
        complianceStatus:
          (data as any).esg?.complianceStatus ||
          (data as any).esgReporting?.complianceStatus ||
          'pending',
      }
    : null;

  return { esgMetrics, loading, error, refresh };
}
