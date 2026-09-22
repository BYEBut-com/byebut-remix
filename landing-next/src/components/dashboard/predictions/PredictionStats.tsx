import { OptimizationPrediction } from '@/hooks/useImperialIntelligence';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Activity, DollarSign, Clock, TrendingUp, 
  Shield, Zap, Target, Code 
} from 'lucide-react';

interface PredictionStatsProps {
  predictions: OptimizationPrediction[];
}

export function PredictionStats({ predictions }: PredictionStatsProps) {
  const totalPredictions = predictions.length;
  const totalEstimatedCost = predictions.reduce((sum, p) => sum + p.estimated_cost_usd, 0);
  const totalEstimatedTime = predictions.reduce((sum, p) => sum + p.estimated_time_hours, 0);
  const averageConfidence = predictions.length > 0 
    ? predictions.reduce((sum, p) => sum + p.confidence_pct, 0) / predictions.length 
    : 0;
  const averagePriority = predictions.length > 0
    ? predictions.reduce((sum, p) => sum + p.priority_score, 0) / predictions.length
    : 0;

  const categoryBreakdown = predictions.reduce((acc, p) => {
    const category = p.category.toLowerCase();
    acc[category] = (acc[category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'performance':
        return <Zap className="w-4 h-4" />;
      case 'security':
        return <Shield className="w-4 h-4" />;
      case 'cost':
        return <DollarSign className="w-4 h-4" />;
      case 'user_experience':
        return <Target className="w-4 h-4" />;
      default:
        return <Code className="w-4 h-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'performance':
        return 'text-yellow-500';
      case 'security':
        return 'text-red-500';
      case 'cost':
        return 'text-green-500';
      case 'user_experience':
        return 'text-blue-500';
      default:
        return 'text-gray-500';
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Total Predictions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalPredictions}</div>
          <p className="text-xs text-muted-foreground mt-1">
            AI-generated optimizations
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <DollarSign className="w-4 h-4" />
            Total Cost
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">${totalEstimatedCost.toLocaleString()}</div>
          <p className="text-xs text-muted-foreground mt-1">
            Estimated implementation cost
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Total Time
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalEstimatedTime.toFixed(0)}h</div>
          <p className="text-xs text-muted-foreground mt-1">
            Estimated implementation time
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Avg Confidence
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{averageConfidence.toFixed(1)}%</div>
          <p className="text-xs text-muted-foreground mt-1">
            Prediction accuracy
          </p>
        </CardContent>
      </Card>

      {/* Category Breakdown */}
      {Object.keys(categoryBreakdown).length > 0 && (
        <Card className="md:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Category Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              {Object.entries(categoryBreakdown).map(([category, count]) => (
                <div key={category} className="flex items-center gap-2">
                  <span className={getCategoryColor(category)}>
                    {getCategoryIcon(category)}
                  </span>
                  <span className="font-medium capitalize">{category}</span>
                  <span className="text-muted-foreground">({count})</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}