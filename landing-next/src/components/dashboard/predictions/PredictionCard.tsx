import { OptimizationPrediction } from '@/hooks/useImperialIntelligence';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui';
import {
  Zap,
  Shield,
  DollarSign,
  Target,
  Code,
  Clock,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';

interface PredictionCardProps {
  prediction: OptimizationPrediction;
  onExecute?: (id: string) => void;
  onBatchAdd?: (id: string) => void;
  isBatched?: boolean;
}

export function PredictionCard({
  prediction,
  onExecute,
  onBatchAdd,
  isBatched = false,
}: PredictionCardProps) {
  const getCategoryIcon = (category: string) => {
    switch (category.toLowerCase()) {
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
    switch (category.toLowerCase()) {
      case 'performance':
        return 'bg-yellow-500';
      case 'security':
        return 'bg-red-500';
      case 'cost':
        return 'bg-green-500';
      case 'user_experience':
        return 'bg-blue-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-500';
    if (score >= 60) return 'text-yellow-500';
    if (score >= 40) return 'text-orange-500';
    return 'text-red-500';
  };

  const getRiskColor = (score: number) => {
    if (score >= 70) return 'text-red-500';
    if (score >= 40) return 'text-yellow-500';
    return 'text-green-500';
  };

  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge className={`${getCategoryColor(prediction.category)} text-white`}>
                <span className="flex items-center gap-1">
                  {getCategoryIcon(prediction.category)}
                  {prediction.category}
                </span>
              </Badge>
              <Badge variant="outline" className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {prediction.source}
              </Badge>
            </div>
            <CardTitle className="text-lg">{prediction.title}</CardTitle>
            <CardDescription className="mt-1">{prediction.description}</CardDescription>
          </div>
          <div className="text-right">
            <div className={`text-2xl font-bold ${getScoreColor(prediction.priority_score)}`}>
              {prediction.priority_score.toFixed(0)}
            </div>
            <p className="text-xs text-muted-foreground">Priority</p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
          <div>
            <p className="text-xs text-muted-foreground">Impact</p>
            <p className={`font-semibold ${getScoreColor(prediction.impact_score)}`}>
              {prediction.impact_score.toFixed(0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Risk</p>
            <p className={`font-semibold ${getRiskColor(prediction.risk_score)}`}>
              {prediction.risk_score.toFixed(0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Effort</p>
            <p className="font-semibold">{prediction.effort_score.toFixed(0)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Cost</p>
            <p className="font-semibold">${prediction.estimated_cost_usd.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Time</p>
            <p className="font-semibold">{prediction.estimated_time_hours.toFixed(1)}h</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
          <div>
            <p className="text-xs text-muted-foreground">ROI</p>
            <p className="font-semibold">{prediction.roi_months.toFixed(1)} months</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Confidence</p>
            <p className="font-semibold">{prediction.confidence_pct.toFixed(0)}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">File</p>
            <p className="font-semibold text-sm truncate">
              {prediction.description.split(' in ').pop()}
            </p>
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs text-muted-foreground mb-2">Implementation Steps:</p>
          <ol className="text-sm space-y-1 list-decimal list-inside">
            {prediction.implementation_steps.slice(0, 3).map((step, idx) => (
              <li key={idx} className="text-muted-foreground">
                {step}
              </li>
            ))}
            {prediction.implementation_steps.length > 3 && (
              <li className="text-muted-foreground">
                +{prediction.implementation_steps.length - 3} more steps
              </li>
            )}
          </ol>
        </div>

        <div className="flex gap-2 mt-4">
          {onExecute && (
            <Button onClick={() => onExecute(prediction.id)} size="sm" className="flex-1">
              <CheckCircle className="w-4 h-4 mr-2" />
              Execute
            </Button>
          )}
          {onBatchAdd && (
            <Button
              onClick={() => onBatchAdd(prediction.id)}
              size="sm"
              variant={isBatched ? 'default' : 'outline'}
              className="flex-1"
            >
              {isBatched ? (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  In Batch
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 mr-2" />
                  Add to Batch
                </>
              )}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
