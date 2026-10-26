import { Target, DollarSign, Clock, TrendingUp } from 'lucide-react';

interface PredictionAccuracyMetrics {
  prediction_accuracy_pct: number;
  cost_estimate_accuracy_pct: number;
  time_estimate_accuracy_pct: number;
  impact_estimate_accuracy_pct: number;
  confidence_calibration: number;
  total_predictions_made: number;
  total_predictions_executed: number;
}

interface PredictionMetricsGridProps {
  metrics?: PredictionAccuracyMetrics;
  hasSufficientData?: boolean;
}

export default function PredictionMetricsGrid({
  metrics,
  hasSufficientData = true,
}: PredictionMetricsGridProps) {
  const metricsData = [
    {
      label: 'Accuracy General',
      value: metrics?.prediction_accuracy_pct ?? null,
      icon: <Target className="w-5 h-5" />,
      color: 'blue',
      format: (v: number | null) =>
        hasSufficientData && v !== null
          ? `${v.toFixed(1)}%`
          : '⚠ Datos insuficientes (< 5 muestras)',
    },
    {
      label: 'Accuracy Costos',
      value: metrics?.cost_estimate_accuracy_pct ?? null,
      icon: <DollarSign className="w-5 h-5" />,
      color: 'emerald',
      format: (v: number | null) =>
        hasSufficientData && v !== null
          ? `${v.toFixed(1)}%`
          : '⚠ Datos insuficientes (< 5 muestras)',
    },
    {
      label: 'Accuracy Tiempo',
      value: metrics?.time_estimate_accuracy_pct ?? null,
      icon: <Clock className="w-5 h-5" />,
      color: 'amber',
      format: (v: number | null) =>
        hasSufficientData && v !== null
          ? `${v.toFixed(1)}%`
          : '⚠ Datos insuficientes (< 5 muestras)',
    },
    {
      label: 'Accuracy Impacto',
      value: metrics?.impact_estimate_accuracy_pct ?? null,
      icon: <TrendingUp className="w-5 h-5" />,
      color: 'purple',
      format: (v: number | null) =>
        hasSufficientData && v !== null
          ? `${v.toFixed(1)}%`
          : '⚠ Datos insuficientes (< 5 muestras)',
    },
  ];

  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-700',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    amber: 'bg-amber-50 border-amber-200 text-amber-700',
    purple: 'bg-purple-50 border-purple-200 text-purple-700',
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {metricsData.map((metric) => (
        <div
          key={metric.label}
          className={`p-6 rounded-2xl border ${colorClasses[metric.color as keyof typeof colorClasses]}`}
        >
          <div className="flex items-center justify-between mb-4">
            <div
              className={`p-2 rounded-lg ${colorClasses[metric.color as keyof typeof colorClasses].replace('border-', 'bg-').replace('text-', 'text-')}`}
            >
              {metric.icon}
            </div>
            <span className="text-xs font-medium opacity-70">
              {metrics?.total_predictions_executed ?? 0} ejecuciones
            </span>
          </div>
          <p className="text-sm font-medium mb-1">{metric.label}</p>
          <p className="text-3xl font-bold">{metric.format(metric.value)}</p>
        </div>
      ))}

      {/* Confidence Calibration */}
      <div className="p-6 rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between mb-4">
          <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
            <Target className="w-5 h-5" />
          </div>
          <span className="text-xs font-medium text-slate-500">Calibración</span>
        </div>
        <p className="text-sm font-medium mb-1">Calibración de Confianza</p>
        <p className="text-3xl font-bold text-slate-900">
          {(metrics?.confidence_calibration ?? 0).toFixed(3)}
        </p>
        <p className="text-xs text-slate-500 mt-2">
          {metrics?.confidence_calibration && metrics.confidence_calibration > 0.1
            ? '⚠️ Overconfident'
            : metrics?.confidence_calibration && metrics.confidence_calibration < -0.1
              ? '⚠️ Underconfident'
              : '✓ Well calibrated'}
        </p>
      </div>
    </div>
  );
}
