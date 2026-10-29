'use client';

import React from 'react';

export interface DataMetricProps {
  label: string;
  value: string | number;
  unit?: string;
  icon?: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  loading?: boolean;
}

export const DataMetric: React.FC<DataMetricProps> = ({
  label,
  value,
  unit,
  icon,
  trend,
  trendValue,
  loading = false,
}) => {
  const trendColor = {
    up: 'text-success',
    down: 'text-danger',
    neutral: 'text-text-secondary',
  }[trend || 'neutral'];

  if (loading) {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-text-secondary">{label}</p>
        <div className="h-8 bg-border-light rounded animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {icon && <div className="text-primary">{icon}</div>}
        <p className="text-xs font-medium text-text-secondary">{label}</p>
      </div>
      <div className="flex items-baseline gap-2">
        <p className="text-2xl font-bold text-text-primary">{value}</p>
        {unit && <p className="text-sm text-text-secondary">{unit}</p>}
      </div>
      {trendValue && (
        <p className={`text-xs font-semibold ${trendColor}`}>
          {trend === 'up' && '↑'} {trend === 'down' && '↓'} {trendValue}
        </p>
      )}
    </div>
  );
};
