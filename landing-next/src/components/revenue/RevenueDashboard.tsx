'use client';

import React from 'react';
import { TrendingUp, DollarSign, RefreshCw, CreditCard, ArrowUpRight } from 'lucide-react';

interface RevenueDashboardProps {
  isLoading?: boolean;
}

export function RevenueDashboard({ isLoading = false }: RevenueDashboardProps) {
  const months = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  const series = [42, 55, 48, 68, 74, 62, 81, 78, 90, 86, 95, 92];

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            Ingresos Recurrentes (MRR)
          </h3>
          <p className="text-slate-400 text-sm mt-1">
            Evolución mensual de ingresos por suscripciones y uso
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          En vivo
        </span>
      </div>

      {isLoading ? (
        <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Cargando métricas de revenue...
        </div>
      ) : (
        <div className="h-48 flex items-end justify-between gap-2 pt-4">
          {series.map((val, idx) => (
            <div key={idx} className="w-full flex flex-col items-center gap-2 group">
              <div
                className="w-full bg-gradient-to-t from-emerald-600/30 to-emerald-400 rounded-t-sm transition-all duration-300 group-hover:from-emerald-600 group-hover:to-emerald-300"
                style={{ height: `${val}%` }}
              />
              <span className="text-[10px] text-slate-500">{months[idx]}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <DollarSign className="w-4 h-4 text-emerald-400" />
          <span>
            MRR actual: <strong className="text-white">$48.2K</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <CreditCard className="w-4 h-4 text-blue-400" />
          <span>
            ARR proyectado: <strong className="text-white">$578K</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ArrowUpRight className="w-4 h-4 text-emerald-400" />
          <span>
            Churn: <strong className="text-white">1.8%</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
