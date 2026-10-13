'use client';

import React from 'react';
import { DollarSign, Zap, BarChart3, TrendingUp } from 'lucide-react';

interface CostTrackerProps {
  totalCost: number;
  totalSavings: number;
  compact?: boolean;
}

export function CostTracker({ totalCost, totalSavings, compact = false }: CostTrackerProps) {
  const roi = totalCost > 0 ? (totalSavings / totalCost) * 100 : 0;
  const netSavings = Math.max(0, totalSavings - totalCost);

  if (compact) {
    return (
      <div className="flex items-center gap-3 bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <DollarSign size={13} className="text-emerald-400" />
          <span className="text-slate-400">Cost:</span>
          <span className="font-mono text-slate-200">${totalCost.toFixed(4)}</span>
        </div>
        <div className="w-px h-3 bg-slate-700" />
        <div className="flex items-center gap-1.5">
          <Zap size={13} className="text-emerald-400" />
          <span className="text-slate-400">Saved:</span>
          <span className="font-mono text-emerald-400">${totalSavings.toFixed(4)}</span>
        </div>
        <div className="w-px h-3 bg-slate-700" />
        <div className="flex items-center gap-1">
          <span className="text-purple-400 font-mono font-medium">
            {roi > 9999 ? '>9999%' : `${roi.toFixed(0)}%`} ROI
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-3 relative overflow-hidden">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>Total Cost</span>
          <DollarSign size={14} className="text-slate-500" />
        </div>
        <div className="text-lg font-mono font-semibold text-slate-200">
          ${totalCost.toFixed(4)}
        </div>
        <div className="text-[10px] text-slate-500 mt-1">Local (&lt;50μs) + Fallback</div>
      </div>

      <div className="bg-emerald-950/20 border border-emerald-900/40 rounded-xl p-3 relative overflow-hidden">
        <div className="flex items-center justify-between text-xs text-emerald-300/80 mb-1">
          <span>Savings Estimados</span>
          <Zap size={14} className="text-emerald-400" />
        </div>
        <div className="text-lg font-mono font-semibold text-emerald-400">
          ${totalSavings.toFixed(4)}
        </div>
        <div className="text-[10px] text-emerald-500/80 mt-1">vs LLM-only ($0.002/1k)</div>
      </div>

      <div className="bg-purple-950/20 border border-purple-900/40 rounded-xl p-3 relative overflow-hidden">
        <div className="flex items-center justify-between text-xs text-purple-300/80 mb-1">
          <span>Ahorro Neto</span>
          <TrendingUp size={14} className="text-purple-400" />
        </div>
        <div className="text-lg font-mono font-semibold text-purple-300">
          ${netSavings.toFixed(4)}
        </div>
        <div className="text-[10px] text-purple-400/80 mt-1">Beneficio real directo</div>
      </div>

      <div className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-3 relative overflow-hidden">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>Multiplicador ROI</span>
          <BarChart3 size={14} className="text-amber-400" />
        </div>
        <div className="text-lg font-mono font-semibold text-amber-300">
          {roi > 9999 ? '>9999x' : `${(roi / 100).toFixed(1)}x`}
        </div>
        <div className="text-[10px] text-slate-500 mt-1">Eficiencia de inferencia</div>
      </div>
    </div>
  );
}
export default CostTracker;
