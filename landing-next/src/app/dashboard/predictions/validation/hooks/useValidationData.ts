'use client';

import { useState, useCallback, useEffect } from 'react';

export interface PredictorMetrics {
  predictor_name: string;
  total_predictions: number;
  total_actualized: number;
  mae: number;
  rmse: number;
  mape: number;
  calibration_error: number;
  last_updated: string;
}

export interface ValidationStatus {
  status: string;
  service: string;
  persistence_enabled: boolean;
  predictors_tracked: number;
  pending_actualizations: number;
  timestamp: string;
}

export interface DriftInfo {
  predictor_name: string;
  drift: 'none' | 'moderate' | 'severe';
}

export interface CalibrationAdjustment {
  confidence_factor: number;
  reason: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';
const VALIDATION_BASE = `${API_BASE}/predictions/validation`;

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body?.message || body?.error || `HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export function useValidationData() {
  const [status, setStatus] = useState<ValidationStatus | null>(null);
  const [metrics, setMetrics] = useState<Record<string, PredictorMetrics>>({});
  const [drift, setDrift] = useState<Record<string, DriftInfo['drift']>>({});
  const [calibrations, setCalibrations] = useState<Record<string, CalibrationAdjustment>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusData, metricsData] = await Promise.all([
        fetchJson<ValidationStatus>(`${VALIDATION_BASE}/status`),
        fetchJson<{ metrics: Record<string, PredictorMetrics> }>(`${VALIDATION_BASE}/metrics`),
      ]);
      setStatus(statusData);
      setMetrics(metricsData.metrics || {});

      // Drift por predictor (una request por nombre — los predictors son pocos)
      const driftEntries = await Promise.all(
        Object.keys(metricsData.metrics || {}).map(async (name) => {
          try {
            const d = await fetchJson<DriftInfo>(
              `${VALIDATION_BASE}/drift/${encodeURIComponent(name)}`
            );
            return [name, d.drift] as const;
          } catch {
            return [name, 'none' as const] as const;
          }
        })
      );
      setDrift(Object.fromEntries(driftEntries));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  const calibrate = useCallback(async (predictorName: string) => {
    const data = await fetchJson<{ adjustment: CalibrationAdjustment }>(
      `${VALIDATION_BASE}/calibrate/${encodeURIComponent(predictorName)}`,
      { method: 'POST' }
    );
    setCalibrations((prev) => ({ ...prev, [predictorName]: data.adjustment }));
    return data.adjustment;
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { status, metrics, drift, calibrations, loading, error, refetch, calibrate };
}
