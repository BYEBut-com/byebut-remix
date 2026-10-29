'use client';

import { Leaf, TrendingUp, ExternalLink } from 'lucide-react';

interface CarbonCreditsCardProps {
  carbonCredits: number;
  co2SavedKg: number;
  change?: number; // percentage change from previous period
  loading?: boolean;
}

export default function CarbonCreditsCard({
  carbonCredits,
  co2SavedKg,
  change = 0,
  loading = false,
}: CarbonCreditsCardProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="animate-pulse h-6 bg-slate-200 rounded w-1/2" />
        <div className="animate-pulse h-12 bg-slate-200 rounded w-3/4" />
        <div className="animate-pulse h-4 bg-slate-200 rounded w-1/3" />
      </div>
    );
  }

  const isPositive = change >= 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 hover:border-emerald-300 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
            <Leaf className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Créditos de Carbono</h3>
            <p className="text-sm text-slate-600">Impacto ambiental verificado</p>
          </div>
        </div>
        {change !== 0 && (
          <div
            className={`flex items-center gap-1 text-sm font-medium ${
              isPositive ? 'text-emerald-600' : 'text-red-600'
            }`}
          >
            <TrendingUp className={`w-4 h-4 ${!isPositive ? 'rotate-180' : ''}`} />
            <span>{Math.abs(change).toFixed(1)}%</span>
          </div>
        )}
      </div>

      {/* Main metric */}
      <div className="space-y-1">
        <p className="text-3xl font-bold text-slate-900">
          {carbonCredits.toFixed(2)}
          <span className="text-lg font-normal text-slate-600 ml-1">tCO2e</span>
        </p>
        <p className="text-sm text-slate-600">
          {co2SavedKg.toFixed(1)} kg CO₂ evitado este período
        </p>
      </div>

      {/* CTA */}
      <a
        href="/dashboard/marketplace"
        className="inline-flex items-center gap-2 text-sm font-medium text-emerald-600 hover:text-emerald-700 transition-colors"
      >
        <span>Usar créditos en marketplace</span>
        <ExternalLink className="w-4 h-4" />
      </a>
    </div>
  );
}
