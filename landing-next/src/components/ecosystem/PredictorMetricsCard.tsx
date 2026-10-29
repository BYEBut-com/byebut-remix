'use client';

import { Brain, AlertTriangle, CheckCircle, TrendingUp } from 'lucide-react';
import { PredictionAccuracyMetrics } from '@/lib/api/ecosystem';

interface PredictorMetricsCardProps {
  metrics: PredictionAccuracyMetrics[];
  anomalies: number;
  loading?: boolean;
}

export default function PredictorMetricsCard({
  metrics,
  anomalies,
  loading = false,
}: PredictorMetricsCardProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="animate-pulse h-6 bg-slate-200 rounded w-1/2" />
        <div className="animate-pulse h-12 bg-slate-200 rounded w-3/4" />
        <div className="animate-pulse h-4 bg-slate-200 rounded w-1/3" />
      </div>
    );
  }

  // Calculate aggregate metrics
  const totalPredictions = metrics.reduce((sum, m) => sum + m.total_predictions, 0);
  const avgAccuracy =
    metrics.length > 0 ? metrics.reduce((sum, m) => sum + m.accuracy_pct, 0) / metrics.length : 0;
  const avgVariance =
    metrics.length > 0 ? metrics.reduce((sum, m) => sum + m.variance_pct, 0) / metrics.length : 0;
  const hasHighVariance = metrics.some((m) => m.variance_pct > 200);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 hover:border-blue-300 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
            <Brain className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Métricas del Predictor</h3>
            <p className="text-sm text-slate-600">Accuracy del motor de predicción</p>
          </div>
        </div>
        {anomalies > 0 && (
          <div className="flex items-center gap-1 text-sm font-medium text-amber-600">
            <AlertTriangle className="w-4 h-4" />
            <span>
              {anomalies} anomalía{anomalies !== 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Main metrics */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <p className="text-sm text-slate-600">Accuracy Promedio</p>
          <p className="text-2xl font-bold text-slate-900">
            {avgAccuracy.toFixed(1)}
            <span className="text-sm font-normal text-slate-600 ml-1">%</span>
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-sm text-slate-600">Total Predicciones</p>
          <p className="text-2xl font-bold text-slate-900">{totalPredictions.toLocaleString()}</p>
        </div>
      </div>

      {/* Variance alert */}
      {hasHighVariance && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-800">Alta varianza detectada</p>
            <p className="text-xs text-amber-700 mt-1">
              Varianza promedio: {avgVariance.toFixed(1)}%. Se recomienda auto-tuning.
            </p>
          </div>
        </div>
      )}

      {/* Status indicator */}
      <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl">
        {avgAccuracy >= 80 ? (
          <CheckCircle className="w-5 h-5 text-emerald-600" />
        ) : avgAccuracy >= 60 ? (
          <TrendingUp className="w-5 h-5 text-amber-600" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-red-600" />
        )}
        <p className="text-sm text-slate-700">
          {avgAccuracy >= 80
            ? 'Predictor funcionando óptimamente'
            : avgAccuracy >= 60
              ? 'Predictor aceptable - considerar tuning'
              : 'Predictor requiere atención'}
        </p>
      </div>

      {/* Domain breakdown */}
      {metrics.length > 0 && (
        <div className="pt-3 border-t border-slate-200">
          <p className="text-xs font-medium text-slate-600 mb-2">Por dominio:</p>
          <div className="space-y-2">
            {metrics.slice(0, 3).map((metric) => (
              <div key={metric.domain} className="flex items-center justify-between text-sm">
                <span className="text-slate-600">{metric.domain}</span>
                <span className="font-medium text-slate-900">
                  {metric.accuracy_pct.toFixed(1)}%
                </span>
              </div>
            ))}
            {metrics.length > 3 && (
              <p className="text-xs text-slate-500">+{metrics.length - 3} dominios más</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
