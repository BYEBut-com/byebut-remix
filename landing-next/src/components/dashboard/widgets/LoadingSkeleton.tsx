'use client';

import React from 'react';

export interface LoadingSkeletonProps {
  cardsCount?: number;
  hasHero?: boolean;
  hasCharts?: boolean;
}

export function LoadingSkeleton({
  cardsCount = 4,
  hasHero = true,
  hasCharts = true,
}: LoadingSkeletonProps) {
  return (
    <div className="space-y-6 pb-12 animate-pulse motion-reduce:animate-none">
      {/* Hero Skeleton */}
      {hasHero && (
        <div className="rounded-3xl p-8 bg-[var(--bb-bg-surface,#111827)]/60 border border-[var(--bb-border-subtle,#1F2937)]">
          <div className="h-6 w-48 bg-slate-800 rounded mb-4" />
          <div className="h-10 w-80 bg-slate-700 rounded mb-4" />
          <div className="h-4 w-96 bg-slate-800 rounded" />
        </div>
      )}

      {/* Grid Cards Skeleton */}
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-${cardsCount} gap-5`}>
        {Array.from({ length: cardsCount }).map((_, i) => (
          <div
            key={i}
            className="p-6 rounded-2xl bg-[var(--bb-bg-surface,#111827)]/70 border border-[var(--bb-border-subtle,#1F2937)]"
          >
            <div className="flex justify-between items-center mb-4">
              <div className="h-4 w-28 bg-slate-800 rounded" />
              <div className="h-8 w-8 bg-slate-800 rounded-xl" />
            </div>
            <div className="h-8 w-36 bg-slate-700 rounded mb-2" />
            <div className="h-3 w-20 bg-slate-800 rounded" />
          </div>
        ))}
      </div>

      {/* Charts Skeleton */}
      {hasCharts && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-[var(--bb-bg-surface,#111827)]/70 border border-[var(--bb-border-subtle,#1F2937)] p-6">
            <div className="h-5 w-32 bg-slate-800 rounded mb-4" />
            <div className="h-48 w-full bg-slate-800/40 rounded-xl" />
          </div>
          <div className="h-72 rounded-2xl bg-[var(--bb-bg-surface,#111827)]/70 border border-[var(--bb-border-subtle,#1F2937)] p-6">
            <div className="h-5 w-32 bg-slate-800 rounded mb-4" />
            <div className="h-48 w-full bg-slate-800/40 rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}
export default LoadingSkeleton;
