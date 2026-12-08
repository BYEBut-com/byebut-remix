'use client';

import React, { useEffect, useState } from 'react';

type MetricAggregation = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'p95';

interface MetricQuery {
  metric_name: string;
  source: string;
  aggregation: MetricAggregation;
  window_seconds: number;
}

interface MetricQueryResponse extends MetricQuery {
  value: number | null;
  sample_count: number;
}

function isMetricAggregation(value: string): value is MetricAggregation {
  return ['count', 'sum', 'avg', 'min', 'max', 'p95'].includes(value);
}

const INITIAL_QUERY: MetricQuery = {
  metric_name: 'latency_ms',
  source: 'planning_agent',
  aggregation: 'avg',
  window_seconds: 3600,
};

function isMetricQueryResponse(value: unknown): value is MetricQueryResponse {
  if (value === null || typeof value !== 'object') return false;
  const response = value as Record<string, unknown>;
  return (
    typeof response.metric_name === 'string' &&
    typeof response.source === 'string' &&
    typeof response.aggregation === 'string' &&
    typeof response.window_seconds === 'number' &&
    (response.value === null ||
      (typeof response.value === 'number' && Number.isFinite(response.value))) &&
    typeof response.sample_count === 'number' &&
    Number.isInteger(response.sample_count) &&
    response.sample_count >= 0
  );
}

function apiErrorMessage(value: unknown): string | null {
  if (
    value !== null &&
    typeof value === 'object' &&
    'error' in value &&
    typeof value.error === 'string'
  ) {
    return value.error;
  }
  return null;
}

export default function AdminMetricsPage() {
  const [filters, setFilters] = useState<MetricQuery>(INITIAL_QUERY);
  const [query, setQuery] = useState<MetricQuery>(INITIAL_QUERY);
  const [data, setData] = useState<MetricQueryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      metric_name: query.metric_name,
      source: query.source,
      aggregation: query.aggregation,
      window_seconds: String(query.window_seconds),
    });

    async function fetchMetrics() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/v1/metrics/query?${params.toString()}`, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            apiErrorMessage(body) || `Error al consultar métricas (${response.status})`
          );
        }
        if (!isMetricQueryResponse(body)) {
          throw new Error('La API devolvió una respuesta de métricas inválida');
        }
        setData(body);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setData(null);
        setError(requestError instanceof Error ? requestError.message : 'Error de conexión');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void fetchMetrics();
    return () => controller.abort();
  }, [query]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery({ ...filters });
  }

  function updateFilter<K extends keyof MetricQuery>(key: K, value: MetricQuery[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="mx-auto max-w-6xl p-8">
      <h1 className="mb-2 text-3xl font-bold text-gray-900 dark:text-white">
        Panel de Métricas Universales (UMS)
      </h1>
      <p className="mb-8 text-gray-600 dark:text-gray-400">
        Consulta agregada de muestras persistidas en Redis.
      </p>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        <section className="rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800 md:col-span-1">
          <h2 className="mb-4 text-xl font-semibold text-gray-800 dark:text-gray-200">
            Filtros de consulta
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="metric-name"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Nombre de la métrica
              </label>
              <input
                id="metric-name"
                type="text"
                value={filters.metric_name}
                onChange={(event) => updateFilter('metric_name', event.target.value)}
                className="w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="metric-source"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Origen (source)
              </label>
              <input
                id="metric-source"
                type="text"
                value={filters.source}
                onChange={(event) => updateFilter('source', event.target.value)}
                className="w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="metric-aggregation"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Agregación
              </label>
              <select
                id="metric-aggregation"
                value={filters.aggregation}
                onChange={(event) => {
                  if (isMetricAggregation(event.target.value)) {
                    updateFilter('aggregation', event.target.value);
                  }
                }}
                className="w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                <option value="count">Count</option>
                <option value="sum">Sum</option>
                <option value="avg">Average (avg)</option>
                <option value="min">Min</option>
                <option value="max">Max</option>
                <option value="p95">Percentile 95 (p95)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="metric-window"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Ventana (segundos)
              </label>
              <input
                id="metric-window"
                type="number"
                value={filters.window_seconds}
                onChange={(event) => updateFilter('window_seconds', Number(event.target.value))}
                className="w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                min="1"
                max={30 * 24 * 60 * 60}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Consultando...' : 'Actualizar consulta'}
            </button>
          </form>
        </section>

        <section className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800 md:col-span-2">
          <div>
            <h2 className="mb-4 text-xl font-semibold text-gray-800 dark:text-gray-200">
              Resultado de consulta
            </h2>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded border border-red-400 bg-red-100 p-4 text-red-700 dark:bg-red-900/30 dark:text-red-300"
              >
                <strong>Error al consultar:</strong> {error}
              </div>
            )}

            {loading && (
              <p role="status" className="text-gray-500 dark:text-gray-400">
                Consultando métricas...
              </p>
            )}

            {data && !error && !loading && (
              <>
                {data.sample_count === 0 ? (
                  <p className="rounded-lg border border-gray-100 bg-gray-50 p-4 text-gray-600 dark:border-gray-700 dark:bg-gray-700/50 dark:text-gray-300">
                    Sin muestras en la ventana seleccionada.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-700/50">
                      <span className="block text-sm text-gray-500 dark:text-gray-400">
                        Valor agregado ({data.aggregation})
                      </span>
                      <span className="text-3xl font-bold text-gray-900 dark:text-white">
                        {data.value === null ? 'Sin dato' : data.value.toLocaleString()}
                      </span>
                    </div>

                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-700/50">
                      <span className="block text-sm text-gray-500 dark:text-gray-400">
                        Muestras analizadas
                      </span>
                      <span className="text-3xl font-bold text-gray-900 dark:text-white">
                        {data.sample_count.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-700/50 dark:text-gray-300">
                  <span>
                    Métrica: <strong>{data.metric_name}</strong>
                  </span>
                  <span className="ml-4">
                    Origen: <strong>{data.source}</strong>
                  </span>
                  <span className="ml-4">
                    Ventana: <strong>{data.window_seconds}s</strong>
                  </span>
                </div>
              </>
            )}
          </div>

          <p className="mt-6 border-t border-gray-100 pt-4 text-xs text-gray-400 dark:border-gray-700">
            Las consultas dependen de la disponibilidad de Redis y de las muestras emitidas.
          </p>
        </section>
      </div>
    </div>
  );
}
