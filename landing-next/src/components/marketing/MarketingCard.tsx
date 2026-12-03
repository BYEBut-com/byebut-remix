'use client';

import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';

interface MarketingCardProps {
  title: string;
  value: string | number;
  change?: string;
  trend?: 'up' | 'down' | 'neutral' | string;
  description?: string;
  icon?: React.ReactNode;
}

export function MarketingCard({ title, value, change, trend, description, icon }: MarketingCardProps) {
  const isUp = trend === 'up';
  const isDown = trend === 'down';

  return (
    <div className="p-5 rounded-2xl bg-slate-900/50 border border-slate-800/80 backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <span className="text-slate-400 text-sm font-medium">{title}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className="mt-3">
        <span className="text-2xl font-bold text-white">{value}</span>
      </div>
      {(change || description) && (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          {change && (
            <span
              className={`inline-flex items-center gap-0.5 font-medium ${
                isUp ? 'text-emerald-400' : isDown ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              {isUp ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : isDown ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : (
                <Minus className="w-3 h-3" />
              )}
              {change}
            </span>
          )}
          {description && <span className="text-slate-500">{description}</span>}
        </div>
      )}
    </div>
  );
}
