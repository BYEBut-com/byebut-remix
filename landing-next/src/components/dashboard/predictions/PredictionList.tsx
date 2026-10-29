import { OptimizationPrediction } from '@/hooks/useImperialIntelligence';
import { PredictionCard } from './PredictionCard';

interface PredictionListProps {
  predictions: OptimizationPrediction[];
  onExecute?: (id: string) => void;
  onBatchAdd?: (id: string) => void;
  batchedIds?: Set<string>;
  selectedCategory?: string;
  sortBy?: 'priority' | 'impact' | 'risk' | 'effort';
}

export function PredictionList({
  predictions,
  onExecute,
  onBatchAdd,
  batchedIds = new Set(),
  selectedCategory = 'all',
  sortBy = 'priority',
}: PredictionListProps) {
  const filteredAndSortedPredictions = predictions
    .filter((p) => selectedCategory === 'all' || p.category.toLowerCase() === selectedCategory)
    .sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          return b.priority_score - a.priority_score;
        case 'impact':
          return b.impact_score - a.impact_score;
        case 'risk':
          return a.risk_score - b.risk_score; // Lower risk first
        case 'effort':
          return a.effort_score - b.effort_score; // Lower effort first
        default:
          return 0;
      }
    });

  if (filteredAndSortedPredictions.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No predictions found for the selected criteria.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {filteredAndSortedPredictions.map((prediction) => (
        <PredictionCard
          key={prediction.id}
          prediction={prediction}
          onExecute={onExecute}
          onBatchAdd={onBatchAdd}
          isBatched={batchedIds.has(prediction.id)}
        />
      ))}
    </div>
  );
}
