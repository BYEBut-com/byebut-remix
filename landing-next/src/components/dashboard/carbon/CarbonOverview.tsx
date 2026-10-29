'use client';

/**
 * CarbonOverview Component
 *
 * Displays total CO₂ saved with animated counter, efficiency score, and key metrics.
 * Task: 3.5 Create carbon dashboard page
 */

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Leaf, TrendingUp, Zap } from 'lucide-react';
import {
  calculateTreeEquivalent,
  calculateKmNotDriven,
  formatCO2,
  getEfficiencyColor,
  CarbonStatsResult,
} from '@/lib/carbon-client';

interface CarbonOverviewProps {
  stats: CarbonStatsResult | null;
  isLoading: boolean;
}

/**
 * AnimatedCounter: Animates a number from 0 to target value
 */
function AnimatedCounter({
  value,
  precision = 3,
  duration = 1000,
}: {
  value: number;
  precision?: number;
  duration?: number;
}) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let animationFrameId: number;
    let startTime: number;

    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime;
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      const currentValue =
        Math.floor(value * progress * Math.pow(10, precision)) / Math.pow(10, precision);
      setDisplayValue(currentValue);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, [value, precision, duration]);

  return <span>{displayValue.toFixed(precision)}</span>;
}

export function CarbonOverview({ stats, isLoading }: CarbonOverviewProps) {
  const totalCo2 = stats?.total_co2_saved_kg ?? 0;
  const efficiencyScore = stats?.efficiency_score ?? 0;
  const treeEquivalent = calculateTreeEquivalent(totalCo2);
  const kmNotDriven = calculateKmNotDriven(totalCo2);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-green-600" />
            Carbon Footprint
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-16 bg-muted rounded animate-pulse" />
          <div className="grid grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-muted rounded animate-pulse" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Leaf className="h-5 w-5 text-green-600" />
          Carbon Footprint
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Main CO₂ Counter */}
        <div className="flex flex-col items-center gap-2 py-4">
          <p className="text-sm text-muted-foreground">Total CO₂ Saved</p>
          <div className="text-5xl font-bold text-green-600">
            <AnimatedCounter value={totalCo2} precision={2} duration={1200} />
          </div>
          <p className="text-xs text-muted-foreground">kg</p>
        </div>

        {/* Efficiency Score */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center gap-2">
            <Zap className={`h-4 w-4 ${getEfficiencyColor(efficiencyScore)}`} />
            <span className="text-sm font-medium">Efficiency Score</span>
          </div>
          <div className={`text-lg font-bold ${getEfficiencyColor(efficiencyScore)}`}>
            {efficiencyScore}/100
          </div>
        </div>

        {/* Equivalents */}
        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col items-center p-3 bg-muted rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Trees Planted</p>
            <p className="text-lg font-bold text-green-600">
              <AnimatedCounter value={treeEquivalent} precision={1} duration={1200} />
            </p>
          </div>

          <div className="flex flex-col items-center p-3 bg-muted rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">km Not Driven</p>
            <p className="text-lg font-bold text-blue-600">
              <AnimatedCounter value={kmNotDriven} precision={0} duration={1200} />
            </p>
          </div>

          <div className="flex flex-col items-center p-3 bg-muted rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Hours Active</p>
            <p className="text-lg font-bold text-purple-600">
              {Math.round((stats?.total_duration_seconds ?? 0) / 3600)}h
            </p>
          </div>
        </div>

        {/* Trend */}
        <div className="flex items-center gap-2 text-sm text-green-600">
          <TrendingUp className="h-4 w-4" />
          <span>Great progress! Keep it up 🌱</span>
        </div>
      </CardContent>
    </Card>
  );
}
