'use client';

import { useCallback, useEffect, useState } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch } from '@/lib/api';
import {
  parsePredictionLearningSnapshot,
  type PredictionLearningSnapshot,
} from './predictionLearning';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-800 bg-slate-950/60 p-2">
      <span className="block text-[9px] uppercase tracking-wide text-slate-500">{label}</span>
      <span className="mt-1 block text-sm font-semibold text-slate-200">{value}</span>
    </div>
  );
}

export default function ContinuousLearningPanel() {
  const enabled = isFeatureEnabled('PREDICTION_FEEDBACK_METRICS');
  const [snapshot, setSnapshot] = useState<PredictionLearningSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/predictions/metrics', {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) {
        throw new Error(`El servicio de predicciones respondió HTTP ${response.status}.`);
      }
      const payload: unknown = await response.json();
      setSnapshot(parsePredictionLearningSnapshot(payload));
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setSnapshot(null);
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [enabled, refresh]);

  const verifiedLoops = [
    {
      name: 'Predicciones y feedback',
      available: enabled,
      detail: enabled
        ? 'Métricas observadas desde /api/v1/predictions/metrics.'
        : 'Deshabilitado por feature flag.',
    },
    {
      name: 'Deuda técnica',
      available: false,
      detail: 'No hay una fuente de métricas de aprendizaje conectada a este panel.',
    },
    {
      name: 'CO₂ y curfew',
      available: false,
      detail: 'No hay una fuente de métricas de aprendizaje conectada a este panel.',
    },
    {
      name: 'Inyección de contexto',
      available: false,
      detail: 'No hay una fuente de métricas de aprendizaje conectada a este panel.',
    },
    {
      name: 'Patrones de éxito',
      available: false,
      detail: 'No hay una fuente de métricas de aprendizaje conectada a este panel.',
    },
  ];

  return (
    <section className="space-y-4 p-3 text-slate-100" aria-label="Estado del aprendizaje">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Aprendizaje y evidencia</h2>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            Solo se muestran datos entregados por el servicio; las fuentes no conectadas aparecen
            como no disponibles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={!enabled || loading}
          className="shrink-0 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Consultando…' : 'Actualizar'}
        </button>
      </header>

      <ul className="space-y-2">
        {verifiedLoops.map((loop) => (
          <li key={loop.name} className="rounded-lg border border-slate-800 bg-slate-900/40 p-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${loop.available ? 'bg-emerald-400' : 'bg-slate-600'}`}
              />
              <span className="text-xs font-medium text-slate-200">{loop.name}</span>
              <span className="ml-auto text-[9px] uppercase text-slate-500">
                {loop.available ? 'fuente conectada' : 'sin fuente'}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{loop.detail}</p>
          </li>
        ))}
      </ul>

      {error && (
        <p
          role="alert"
          className="rounded border border-red-700/50 bg-red-950/30 p-2 text-[10px] text-red-300"
        >
          No se pudieron cargar métricas de aprendizaje: {error}
        </p>
      )}

      {snapshot && (
        <div className="space-y-2 rounded-lg border border-indigo-900/50 bg-indigo-950/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-indigo-100">
              Feedback de predicciones · acumulado del proceso
            </h3>
            <span className="text-[9px] text-slate-500">
              Actualizado {new Date(snapshot.lastUpdated).toLocaleString()}
            </span>
          </div>
          {!snapshot.hasSufficientData && (
            <p role="status" className="text-[10px] text-amber-300">
              El servicio indica que todavía no hay datos suficientes para evaluar precisión o
              ajustar umbrales.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Metric
              label="Predicciones registradas"
              value={String(snapshot.accuracyMetrics.total_predictions_made)}
            />
            <Metric
              label="Predicciones ejecutadas"
              value={String(snapshot.accuracyMetrics.total_predictions_executed)}
            />
            <Metric
              label="Precisión de predicción"
              value={
                snapshot.hasSufficientData &&
                snapshot.accuracyMetrics.prediction_accuracy_pct !== null
                  ? `${snapshot.accuracyMetrics.prediction_accuracy_pct.toFixed(1)}%`
                  : '⚠ Datos insuficientes (< 5 muestras)'
              }
            />
            <Metric
              label="Precisión de costo"
              value={
                snapshot.hasSufficientData &&
                snapshot.accuracyMetrics.cost_estimate_accuracy_pct !== null
                  ? `${snapshot.accuracyMetrics.cost_estimate_accuracy_pct.toFixed(1)}%`
                  : '⚠ Datos insuficientes (< 5 muestras)'
              }
            />
            <Metric
              label="Precisión de tiempo"
              value={
                snapshot.hasSufficientData &&
                snapshot.accuracyMetrics.time_estimate_accuracy_pct !== null
                  ? `${snapshot.accuracyMetrics.time_estimate_accuracy_pct.toFixed(1)}%`
                  : '⚠ Datos insuficientes (< 5 muestras)'
              }
            />
            <Metric
              label="Precisión de impacto"
              value={
                snapshot.hasSufficientData &&
                snapshot.accuracyMetrics.impact_estimate_accuracy_pct !== null
                  ? `${snapshot.accuracyMetrics.impact_estimate_accuracy_pct.toFixed(1)}%`
                  : '⚠ Datos insuficientes (< 5 muestras)'
              }
            />
          </div>
        </div>
      )}
    </section>
  );
}
