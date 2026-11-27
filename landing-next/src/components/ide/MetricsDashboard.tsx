'use client';

import { useCallback, useEffect, useState } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import {
  parseSubagentMetrics,
  readWorkflowHistory,
  type SubagentMetrics,
  type WorkflowRunRecord,
} from './workflowAnalytics';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-700/50 bg-slate-800/40 p-3">
      <div className="text-[10px] text-slate-400">{label}</div>
      <div className="mt-1 text-lg font-semibold text-white">{value}</div>
    </div>
  );
}

export function MetricsDashboard() {
  const featureEnabled = isFeatureEnabled('METRICS_DASHBOARD');
  const analyticsEnabled = isFeatureEnabled('WORKFLOW_ANALYTICS');
  const [metrics, setMetrics] = useState<SubagentMetrics | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsNotImplemented, setMetricsNotImplemented] = useState(false);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<WorkflowRunRecord[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadMetrics = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setMetricsError(null);
    setMetricsNotImplemented(false);
    try {
      const response = await fetch('/api/v1/subagents/metrics', {
        method: 'GET',
        cache: 'no-store',
        signal,
      });
      const payload: unknown = await response.json().catch(() => null);
      // 501 honesto: el sidecar no implementa métricas de ejecución —
      // se muestra como "no implementado", no como error genérico.
      const errorCode =
        payload && typeof payload === 'object'
          ? String((payload as { error_code?: unknown }).error_code ?? '')
          : '';
      if (response.status === 501 || errorCode.includes('NOT_IMPLEMENTED')) {
        setMetrics(null);
        setMetricsNotImplemented(true);
        return;
      }
      if (!response.ok) {
        throw new Error(`El sidecar rechazó las métricas (HTTP ${response.status}).`);
      }
      setMetrics(parseSubagentMetrics(payload));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setMetricsError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!featureEnabled) return;

    const controller = new AbortController();
    void loadMetrics(controller.signal);
    if (analyticsEnabled) {
      try {
        setHistory(readWorkflowHistory(window.localStorage));
        setHistoryError(null);
      } catch (error) {
        setHistoryError(errorMessage(error));
      }
    }

    return () => controller.abort();
  }, [analyticsEnabled, featureEnabled, loadMetrics]);

  if (!featureEnabled) return null;

  const localSuccesses = history.filter((record) => record.succeeded).length;
  const localFailures = history.length - localSuccesses;
  const localSuccessRate =
    history.length > 0 ? `${Math.round((localSuccesses / history.length) * 100)}%` : 'Sin datos';

  return (
    <section className="space-y-4" aria-label="Métricas observadas del IDE">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Métricas observadas
        </h2>
        <button
          type="button"
          onClick={() => void loadMetrics()}
          disabled={loading}
          className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-500 hover:text-white disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Orquestador Rust · acumulado del proceso
        </h3>
        {metricsNotImplemented ? (
          <p className="rounded border border-slate-700/50 bg-slate-800/40 p-2 text-[10px] text-slate-400">
            Métricas de ejecución no implementadas en el sidecar Rust (HTTP 501). El orquestador no
            expone métricas de tareas todavía — esto no es un error de conexión.
          </p>
        ) : metricsError ? (
          <p
            role="alert"
            className="rounded border border-red-700/50 bg-red-950/30 p-2 text-[10px] text-red-300"
          >
            No se pudieron obtener las métricas reales: {metricsError}
          </p>
        ) : metrics ? (
          <div className="grid grid-cols-2 gap-2">
            <MetricCard
              label="Subagentes registrados"
              value={String(metrics.registered_subagents)}
            />
            <MetricCard label="Tareas en cola" value={String(metrics.queue_depth)} />
            <MetricCard label="Tareas procesadas" value={String(metrics.total_tasks_processed)} />
            <MetricCard
              label="Tasa de éxito"
              value={`${(metrics.success_rate * 100).toFixed(1)}%`}
            />
            <MetricCard label="Tareas exitosas" value={String(metrics.successful_tasks)} />
            <MetricCard label="Tareas fallidas" value={String(metrics.failed_tasks)} />
            <MetricCard
              label="Latencia promedio"
              value={`${Math.round(metrics.average_latency_ms)} ms`}
            />
          </div>
        ) : (
          <p className="text-[10px] text-slate-500">
            {loading ? 'Consultando el sidecar…' : 'Sin datos disponibles.'}
          </p>
        )}
      </div>

      {metrics && Object.keys(metrics.latency_by_subagent).length > 0 && (
        <div>
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Latencia por subagente · ms
          </h3>
          <ul className="space-y-1">
            {Object.entries(metrics.latency_by_subagent)
              .sort(([, a], [, b]) => a - b)
              .map(([name, latency]) => (
                <li key={name} className="flex justify-between gap-2 text-[10px] text-slate-300">
                  <span className="truncate">{name}</span>
                  <span className="font-mono">{Math.round(latency)} ms</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {analyticsEnabled && (
        <div>
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Análisis de workflow · este navegador
          </h3>
          {historyError ? (
            <p role="alert" className="text-[10px] text-amber-300">
              No se pudo leer el historial local: {historyError}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <MetricCard label="Análisis completados" value={String(localSuccesses)} />
              <MetricCard label="Solicitudes fallidas" value={String(localFailures)} />
              <MetricCard label="Tasa local de respuesta" value={localSuccessRate} />
              <MetricCard label="Registros conservados" value={String(history.length)} />
            </div>
          )}
          <p className="mt-2 text-[9px] text-slate-500">
            El historial de workflows se guarda solo en este navegador. Las métricas del orquestador
            corresponden al proceso activo y pueden reiniciarse.
          </p>
        </div>
      )}
    </section>
  );
}
