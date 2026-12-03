/**
 * ForecastPanel.tsx
 *
 * Componente de panel para visualizar las proyecciones y métricas de precisión
 * del Motor de Tasación de ByeBut. Consume los endpoints autenticados de la API
 * de forma paralela y maneja estados de carga, error y vacíos de manera robusta.
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { TrendingUp, RefreshCw, AlertCircle, BarChart3, ShieldCheck } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// Constante estable: un default `features = {}` inline crearía un objeto
// nuevo por render y dispararía el useEffect en loop infinito.
const EMPTY_FEATURES: Record<string, number> = {};

interface ForecastPanelProps {
  domain?: string;
  title?: string;
  features?: Record<string, number>;
  /** Org objetivo para endpoints /session/* (default: primera org del usuario). */
  orgId?: string;
  className?: string;
}

interface PredictResponse {
  success: boolean;
  prediction?: {
    status?: string;
    fused?: Record<string, unknown>;
    domain?: string;
  };
  organization?: {
    id: string;
  };
  error?: string;
}

interface AccuracyResponse {
  success: boolean;
  accuracy?: {
    global?: Record<string, unknown>;
    by_domain?: Record<string, { accuracy?: number; score?: number }>;
  };
}

export function ForecastPanel({
  domain = 'EnergySystems',
  title = 'Proyección del motor de tasación',
  features = EMPTY_FEATURES,
  orgId,
  className = '',
}: ForecastPanelProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [predictionData, setPredictionData] = useState<PredictResponse['prediction'] | null>(null);
  const [accuracyValue, setAccuracyValue] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const fetchData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [predictRes, accuracyRes] = await Promise.all([
          authenticatedFetch('/api/v1/tasacion/session/predict', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              domain,
              features,
              ...(orgId ? { org_id: orgId } : {}),
            }),
          }),
          authenticatedFetch(
            `/api/v1/tasacion/session/accuracy${orgId ? `?org_id=${encodeURIComponent(orgId)}` : ''}`,
            { method: 'GET' }
          ),
        ]);

        if (predictRes.status === 503) {
          throw new Error('El motor está iniciando, reintentá en unos segundos');
        }

        if (!predictRes.ok) {
          throw new Error(`Error al obtener la predicción (Código ${predictRes.status})`);
        }

        const predictJson: PredictResponse = await predictRes.json();

        if (!predictJson.success) {
          throw new Error(predictJson.error || 'No se pudo completar la tasación');
        }

        setPredictionData(predictJson.prediction || null);

        if (accuracyRes.ok) {
          const accuracyJson: AccuracyResponse = await accuracyRes.json();
          if (accuracyJson.success && accuracyJson.accuracy?.by_domain) {
            const domainMetrics = accuracyJson.accuracy.by_domain[domain];
            if (domainMetrics) {
              const rawAcc = domainMetrics.accuracy ?? domainMetrics.score ?? null;
              if (typeof rawAcc === 'number') {
                setAccuracyValue(rawAcc > 1 ? rawAcc : rawAcc * 100);
              }
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Ocurrió un error inesperado al conectar con el motor');
        }
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [domain, features, orgId]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatDimensionKey = (key: string): string => {
    return key
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatDimensionValue = (key: string, value: number): string => {
    const formattedNum = value.toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });

    if (key.includes('_usd')) return `${formattedNum} USD`;
    if (key.includes('_mwh')) return `${formattedNum} MWh`;
    if (key.includes('_pct')) return `${formattedNum}%`;
    if (key.includes('_years') || key.includes('_anos')) return `${formattedNum} años`;
    if (key.includes('_hours')) return `${formattedNum} hs`;

    return formattedNum;
  };

  // fused llega como objeto con campos escalares + `outcomes` (dims extra
  // anidadas). Aplanamos a [dim, valor] solo numéricos — la API pública no
  // expone members ni weights_used (caja negra).
  const fusedEntries: [string, number][] = (() => {
    const f = predictionData?.fused;
    if (!f || typeof f !== 'object') return [];
    const entries: [string, number][] = [];
    for (const [key, value] of Object.entries(f)) {
      if (typeof value === 'number') {
        entries.push([key, value]);
      } else if (key === 'outcomes' && value && typeof value === 'object') {
        for (const [dim, v] of Object.entries(value as Record<string, unknown>)) {
          if (typeof v === 'number') entries.push([dim, v]);
        }
      }
    }
    return entries;
  })();

  const hasFusedData = fusedEntries.length > 0;
  const isNoData =
    predictionData?.status === 'no_data' ||
    predictionData?.status === 'no_backends' ||
    !hasFusedData;

  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 text-zinc-100 shadow-xl backdrop-blur-md ${className}`}
    >
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-500/10 p-2.5 text-indigo-400 border border-indigo-500/20">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-zinc-100">{title}</h3>
            <p className="text-xs text-zinc-400">
              Dominio: <span className="font-medium text-zinc-300">{domain}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {accuracyValue !== null && (
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>accuracy medida: {accuracyValue.toFixed(1)}%</span>
            </div>
          )}
          <button
            onClick={() => fetchData(true)}
            disabled={loading || isRefreshing}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/50 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
            title="Actualizar proyecciones"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      <div className="mt-5">
        {loading && !isRefreshing ? (
          <div className="flex h-48 flex-col items-center justify-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
            <p className="text-xs text-zinc-400">Consultando el motor...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-red-300">No se pudo cargar la predicción</p>
              <p className="text-xs text-red-400/80">{error}</p>
            </div>
            <button
              onClick={() => fetchData(true)}
              className="mt-2 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/30"
            >
              Reintentar
            </button>
          </div>
        ) : isNoData ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 p-8 text-center">
            <BarChart3 className="h-8 w-8 text-zinc-600" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-zinc-300">Sin datos suficientes</p>
              <p className="text-xs text-zinc-500">
                Todavía no hay mediciones para este dominio. Probá con otro o más adelante.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fusedEntries.map(([key, value]) => (
              <div
                key={key}
                className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-4 transition-all hover:border-zinc-700"
              >
                <span className="text-xs font-medium text-zinc-400">{formatDimensionKey(key)}</span>
                <span className="mt-2 text-xl font-bold tracking-tight text-zinc-100">
                  {typeof value === 'number' ? formatDimensionValue(key, value) : String(value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {accuracyValue !== null && (
        <div className="mt-4 flex sm:hidden items-center justify-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>accuracy medida: {accuracyValue.toFixed(1)}%</span>
        </div>
      )}
    </div>
  );
}
