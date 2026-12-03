'use client';

import React from 'react';
import { TrendingUp } from 'lucide-react';

interface FintechDashboardProps {
  loading?: boolean;
  metrics?: any;
  items?: any[];
}

export function FintechDashboard({ loading = false }: FintechDashboardProps) {
  // Curva simulada de valuaciones vs score FactCheck
  const series = [42, 58, 51, 72, 68, 85, 79, 92, 88, 95, 90, 97];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Valor tasado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-400" /> Score FactCheck
        </span>
      </div>

      {loading ? (
        <div className="h-56 flex items-center justify-center text-slate-500 text-sm">
          Cargando evolución de valuaciones...
        </div>
      ) : (
        <div className="h-56 flex items-end justify-between gap-2 pt-4">
          {series.map((val, idx) => (
            <div key={idx} className="w-full flex flex-col items-center gap-2 group">
              <div
                className="w-full bg-gradient-to-t from-emerald-600/30 to-emerald-400 rounded-t-sm transition-all duration-300 group-hover:from-emerald-600 group-hover:to-emerald-300"
                style={{ height: `${val}%` }}
              />
              <span className="text-[10px] text-slate-500">{idx * 2}d</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          Tendencia positiva en precisión de tasación
        </span>
        <span>Actualizado en tiempo real</span>
      </div>
    </div>
  );
}
