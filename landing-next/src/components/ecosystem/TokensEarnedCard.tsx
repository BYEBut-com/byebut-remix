'use client';

import { Coins, TrendingUp, DollarSign } from 'lucide-react';

interface TokensEarnedCardProps {
  tokensEarned: number;
  revenueUsd: number;
  byePriceUsd: number;
  change?: number; // percentage change from previous period
  loading?: boolean;
}

export default function TokensEarnedCard({
  tokensEarned,
  revenueUsd,
  byePriceUsd,
  change = 0,
  loading = false,
}: TokensEarnedCardProps) {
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
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 hover:border-amber-300 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
            <Coins className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">$BYE Tokens</h3>
            <p className="text-sm text-slate-600">Recompensas ecosistémicas</p>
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
          {tokensEarned.toLocaleString()}
          <span className="text-lg font-normal text-slate-600 ml-1">$BYE</span>
        </p>
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <DollarSign className="w-4 h-4" />
          <span>
            ${revenueUsd.toFixed(2)} USD (${byePriceUsd.toFixed(4)}/$BYE)
          </span>
        </div>
      </div>

      {/* Price info */}
      <div className="p-3 bg-amber-50 rounded-xl">
        <p className="text-xs text-amber-800">
          Precio actual: ${byePriceUsd.toFixed(6)} USD por $BYE
        </p>
      </div>
    </div>
  );
}
