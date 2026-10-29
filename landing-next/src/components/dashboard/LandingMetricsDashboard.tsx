/**
 * LandingMetricsDashboard - Dashboard de métricas de landing en tiempo real
 *
 * Visualiza:
 * - Métricas del predictor (accuracy, error rate)
 * - Distribución de segmentos
 * - Funnel de conversión
 * - Top performing sections
 * - Recomendaciones más exitosas
 *
 * Integration with: useLandingPredictor -> fetchMetrics()
 */

'use client';

import { useState, useEffect } from 'react';
import { useLandingPredictor, type LandingMetricsResponse } from '@/hooks/useLandingPredictor';

interface LandingMetricsDashboardProps {
  showInProduction?: boolean; // Default: false (only show in dev)
  refreshInterval?: number; // Default: 60000ms (1 minute)
}

export function LandingMetricsDashboard({
  showInProduction = false,
  refreshInterval = 60000,
}: LandingMetricsDashboardProps) {
  const { metrics, fetchMetrics, isLoading, error, usingFallback } = useLandingPredictor();
  const [isVisible, setIsVisible] = useState(false);

  // Only show in development mode unless explicitly enabled
  const isDev = process.env.NODE_ENV === 'development';
  if (!isDev && !showInProduction) {
    return null;
  }

  useEffect(() => {
    // Fetch metrics on mount
    fetchMetrics();

    // Refresh metrics periodically
    const interval = setInterval(() => {
      fetchMetrics();
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [fetchMetrics, refreshInterval]);

  if (!metrics) {
    return (
      <div
        className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 max-w-sm border border-slate-200"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2">
          {isLoading && !error && (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-emerald-500" />
          )}
          <span className="text-sm text-slate-600">
            {error ? `Analíticas no disponibles: ${error}` : 'Cargando analíticas verificadas...'}
          </span>
        </div>
      </div>
    );
  }

  const totalVisitors = metrics.total_visitors;
  const avgScrollDepth = (metrics.avg_scroll_depth * 100).toFixed(1);
  const avgTimeOnPage = metrics.avg_time_on_page.toFixed(1);
  const predictionsAccuracy = (metrics.predictions_accuracy * 100).toFixed(1);

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-xl p-6 max-w-md border border-slate-200 z-50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-slate-900">Métricas de Landing</h3>
        <button
          onClick={() => setIsVisible(!isVisible)}
          className="text-slate-500 hover:text-slate-700"
          aria-label="Toggle dashboard"
        >
          {isVisible ? '▼' : '▶'}
        </button>
      </div>

      {usingFallback && (
        <div className="mb-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
          <span className="text-xs text-amber-700 font-medium">
            ⚠️ Modo fallback (predictor offline)
          </span>
        </div>
      )}

      {isVisible && (
        <div className="space-y-4">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">Visitantes Totales</div>
              <div className="text-xl font-bold text-slate-900">
                {totalVisitors.toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">Accuracy Predicciones</div>
              <div className="text-xl font-bold text-emerald-600">{predictionsAccuracy}%</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">Scroll Promedio</div>
              <div className="text-xl font-bold text-slate-900">{avgScrollDepth}%</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">Tiempo Promedio</div>
              <div className="text-xl font-bold text-slate-900">{avgTimeOnPage}s</div>
            </div>
          </div>

          {/* Segment Distribution */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">
              Distribución de Segmentos
            </div>
            <div className="space-y-2">
              {Object.entries(metrics.segment_distribution).map(([segment, count]) => {
                const percentage = ((count / totalVisitors) * 100).toFixed(1);
                return (
                  <div key={segment} className="flex items-center gap-2">
                    <div className="flex-1 text-xs text-slate-600 capitalize">{segment}</div>
                    <div className="w-24 bg-slate-200 rounded-full h-2">
                      <div
                        className="bg-emerald-500 h-2 rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 w-12 text-right">{percentage}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conversion Funnel */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Funnel de Conversión</div>
            <div className="space-y-2">
              {Object.entries(metrics.conversion_funnel).map(([stage, percentage]) => {
                return (
                  <div key={stage} className="flex items-center gap-2">
                    <div className="flex-1 text-xs text-slate-600 capitalize">
                      {stage.replace(/_/g, ' ')}
                    </div>
                    <div className="w-24 bg-slate-200 rounded-full h-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 w-12 text-right">
                      {percentage.toFixed(1)}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Performing Sections */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Secciones Top</div>
            <div className="flex flex-wrap gap-2">
              {metrics.top_performing_sections.map((section) => (
                <span
                  key={section}
                  className="px-2 py-1 bg-emerald-100 text-emerald-700 text-xs rounded-full font-medium"
                >
                  {section}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div className="mt-4 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
              <span className="text-xs text-red-700">Error: {error}</span>
            </div>
          )}
        </div>
      )}

      {!isVisible && (
        <div className="text-xs text-slate-500">
          {totalVisitors.toLocaleString()} visitantes • {predictionsAccuracy}% accuracy
        </div>
      )}
    </div>
  );
}
