'use client';

import React from 'react';
import { type LucideIcon, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

export interface MetricCardProps {
  title: string;
  value: string | number;
  unit?: string;
  icon?: LucideIcon;
  change?: {
    value: number;
    period?: string;
    isPositiveGood?: boolean;
  };
  status?: 'healthy' | 'warning' | 'critical' | 'neutral';
  subtitle?: string;
  isLoading?: boolean;
  sidecarSource?: 'core' | 'media' | 'prediction' | 'gateway';
  onClick?: () => void;
}

export function MetricCard({
  title,
  value,
  unit,
  icon: Icon,
  change,
  status = 'neutral',
  subtitle,
  isLoading,
  sidecarSource,
  onClick,
}: MetricCardProps) {
  if (isLoading) {
    return (
      <div className={`p-6 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} animate-pulse`}>
        <div className="h-4 w-24 bg-slate-800 rounded mb-4" />
        <div className="h-8 w-32 bg-slate-700 rounded mb-2" />
        <div className="h-3 w-16 bg-slate-800 rounded" />
      </div>
    );
  }

  const statusStyle = DASHBOARD_TOKENS.status[status];

  return (
    <div
      onClick={onClick}
      className={`p-6 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:scale-[1.01]' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-slate-400">{title}</span>
        <div className="flex items-center gap-2">
          {sidecarSource && (
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800/80 text-cyan-400 border border-cyan-800/40">
              {sidecarSource}
            </span>
          )}
          {Icon && (
            <div className={`p-2 rounded-xl ${statusStyle.bg}`}>
              <Icon className={`w-5 h-5 ${statusStyle.text}`} />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-3xl font-bold tracking-tight text-white">{value}</span>
        {unit && <span className="text-sm font-medium text-slate-400">{unit}</span>}
      </div>

      <div className="flex items-center justify-between mt-3 text-xs">
        {change ? (
          <div
            className={`flex items-center gap-1 font-semibold ${
              change.value > 0
                ? change.isPositiveGood !== false
                  ? 'text-emerald-400'
                  : 'text-rose-400'
                : change.value < 0
                  ? change.isPositiveGood !== false
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                  : 'text-slate-400'
            }`}
          >
            {change.value > 0 ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : change.value < 0 ? (
              <TrendingDown className="w-3.5 h-3.5" />
            ) : (
              <Minus className="w-3.5 h-3.5" />
            )}
            <span>
              {change.value > 0 ? `+${change.value}%` : `${change.value}%`}{' '}
              {change.period && `vs ${change.period}`}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">{subtitle ?? ''}</span>
        )}
      </div>
    </div>
  );
}
export default MetricCard;
