'use client';

import { Heart, TrendingUp } from 'lucide-react';

interface WellbeingScoreCardProps {
  score: number;
  achievements: number;
  change?: number; // percentage change from previous period
  loading?: boolean;
}

export default function WellbeingScoreCard({
  score,
  achievements,
  change = 0,
  loading = false,
}: WellbeingScoreCardProps) {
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
  const scoreColor =
    score >= 80 ? 'text-emerald-600' : score >= 60 ? 'text-amber-600' : 'text-red-600';
  const scoreBg = score >= 80 ? 'bg-emerald-100' : score >= 60 ? 'bg-amber-100' : 'bg-red-100';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 hover:border-rose-300 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl ${scoreBg} flex items-center justify-center`}>
            <Heart className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Score de Bienestar</h3>
            <p className="text-sm text-slate-600">Salud digital y mental</p>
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
        <p className={`text-3xl font-bold ${scoreColor}`}>
          {score.toFixed(0)}
          <span className="text-lg font-normal text-slate-600 ml-1">/100</span>
        </p>
        <p className="text-sm text-slate-600">
          {achievements} logro{achievements !== 1 ? 's' : ''} de bienestar este período
        </p>
      </div>

      {/* Progress bar */}
      <div className="w-full bg-slate-200 rounded-full h-2">
        <div
          className={`h-2 rounded-full transition-all ${
            score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-500' : 'bg-red-500'
          }`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}
