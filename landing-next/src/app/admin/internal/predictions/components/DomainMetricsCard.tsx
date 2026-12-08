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

interface DomainMetricsCardProps {
  domain: string;
  metrics: PredictionAccuracyMetrics;
}

export default function DomainMetricsCard({ domain, metrics }: DomainMetricsCardProps) {
  const getConfidenceStatus = (calibration: number) => {
    if (calibration > 0.1) return { label: 'Sobreconfiado', color: 'text-amber-600' };
    if (calibration < -0.1) return { label: 'Subconfiado', color: 'text-amber-600' };
    return { label: 'Bien calibrado', color: 'text-emerald-600' };
  };

  const confidenceStatus = getConfidenceStatus(metrics.confidence_calibration ?? 0);

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6 hover:border-blue-300 transition-colors">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-slate-100 truncate">{domain}</h3>
        <span className="text-xs text-slate-500 bg-white/[0.08] px-2 py-1 rounded-full">
          {metrics.total_predictions_executed ?? 0} predicciones
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Target className="w-4 h-4" />
            <span>Accuracy</span>
          </div>
          <span className="font-semibold">
            {(metrics.prediction_accuracy_pct ?? 0).toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <DollarSign className="w-4 h-4" />
            <span>Costos</span>
          </div>
          <span className="font-semibold">
            {(metrics.cost_estimate_accuracy_pct ?? 0).toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Clock className="w-4 h-4" />
            <span>Tiempo</span>
          </div>
          <span className="font-semibold">
            {(metrics.time_estimate_accuracy_pct ?? 0).toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <TrendingUp className="w-4 h-4" />
            <span>Impacto</span>
          </div>
          <span className="font-semibold">
            {(metrics.impact_estimate_accuracy_pct ?? 0).toFixed(1)}%
          </span>
        </div>

        <div className="pt-3 border-t border-white/[0.08]">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Calibración</span>
            <span className={`text-xs font-medium ${confidenceStatus.color}`}>
              {confidenceStatus.label}
            </span>
          </div>
          <div className="mt-1 h-2 bg-white/[0.08] rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, ((metrics.confidence_calibration ?? 0) + 0.2) * 250))}%`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
