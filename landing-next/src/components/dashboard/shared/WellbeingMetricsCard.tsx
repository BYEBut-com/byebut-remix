'use client';

import { Heart, Activity, Brain, Star } from 'lucide-react';
import { WellbeingMetrics } from '@/types/sector-shared';

interface WellbeingMetricsCardProps {
  data: WellbeingMetrics;
  title?: string;
  metrics: Array<{
    label: string;
    value: number;
    unit?: string;
    color: string;
  }>;
  className?: string;
  compact?: boolean;
}

export function WellbeingMetricsCard({
  data,
  title = 'Wellbeing',
  metrics,
  className = '',
  compact = false,
}: WellbeingMetricsCardProps) {
  const getIcon = (label: string) => {
    if (label.toLowerCase().includes('sleep') || label.toLowerCase().includes('sueño')) {
      return Heart;
    }
    if (label.toLowerCase().includes('focus') || label.toLowerCase().includes('enfoque')) {
      return Brain;
    }
    if (
      label.toLowerCase().includes('engagement') ||
      label.toLowerCase().includes('satisfaction')
    ) {
      return Star;
    }
    return Activity;
  };

  if (compact) {
    return (
      <div className={`bg-white rounded-lg shadow p-4 ${className}`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center">
            <Heart className="w-4 h-4 mr-2" />
            {title}
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {metrics.slice(0, 4).map((metric, idx) => {
            const Icon = getIcon(metric.label);
            return (
              <div key={idx} className={`${metric.color} rounded p-2`}>
                <div className="text-xs opacity-70">{metric.label}</div>
                <div className="text-lg font-bold">
                  {metric.value}
                  {metric.unit && <span className="text-sm font-normal ml-1">{metric.unit}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
        <Heart className="w-5 h-5 mr-2" />
        {title}
      </h2>
      <div className="grid md:grid-cols-3 gap-4">
        {metrics.map((metric, idx) => {
          const Icon = getIcon(metric.label);
          return (
            <div key={idx} className={`${metric.color} rounded-lg p-4`}>
              <div className="text-sm mb-1 opacity-70">{metric.label}</div>
              <div className="text-2xl font-bold">
                {metric.value}
                {metric.unit && <span className="text-sm font-normal ml-1">{metric.unit}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
