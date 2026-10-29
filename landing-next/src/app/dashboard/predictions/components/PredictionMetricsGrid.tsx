import React from 'react';
import { Target, DollarSign, Clock, TrendingUp } from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';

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
  const getFormatValue = (val: number | undefined | null) => {
    if (!hasSufficientData || val === null || val === undefined) {
      return 'N/D';
    }
    return `${val.toFixed(1)}%`;
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        title="Accuracy General"
        value={getFormatValue(metrics?.prediction_accuracy_pct)}
        icon={Target}
        status={
          metrics?.prediction_accuracy_pct && metrics.prediction_accuracy_pct > 80
            ? 'healthy'
            : 'warning'
        }
        subtitle={hasSufficientData ? 'Predicciones validadas' : 'Muestras insuficientes (<5)'}
        sidecarSource="prediction"
      />
      <MetricCard
        title="Accuracy Costos"
        value={getFormatValue(metrics?.cost_estimate_accuracy_pct)}
        icon={DollarSign}
        status="healthy"
        subtitle={hasSufficientData ? 'Estimación presupuestaria' : 'Muestras insuficientes (<5)'}
        sidecarSource="prediction"
      />
      <MetricCard
        title="Accuracy Tiempo"
        value={getFormatValue(metrics?.time_estimate_accuracy_pct)}
        icon={Clock}
        status="healthy"
        subtitle={
          hasSufficientData ? 'Estimación de latencia/plazos' : 'Muestras insuficientes (<5)'
        }
        sidecarSource="prediction"
      />
      <MetricCard
        title="Accuracy Impacto"
        value={getFormatValue(metrics?.impact_estimate_accuracy_pct)}
        icon={TrendingUp}
        status="healthy"
        subtitle={hasSufficientData ? 'Retorno y eficacia de valor' : 'Muestras insuficientes (<5)'}
        sidecarSource="prediction"
      />
    </div>
  );
}
