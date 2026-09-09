'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

interface ScreenTimeData {
  todayMinutes: number;
  weeklyAverageMinutes: number;
  limitMinutes: number;
}

function formatTime(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}

export function ScreenTimeWidget({ accountId }: { accountId?: string }) {
  const [data, setData] = useState<ScreenTimeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accountId) {
      setLoading(false);
      return;
    }
    fetch(`${apiUrl}/api/dashboard/stats?account_id=${accountId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.screenTime) {
          setData({
            todayMinutes: d.screenTime.todayMinutes ?? 0,
            weeklyAverageMinutes: d.screenTime.weeklyAverageMinutes ?? 0,
            limitMinutes: 240, // default 4h limit
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [accountId]);

  if (loading) return <Skeleton className="h-24 w-full" />;

  const today = data?.todayMinutes ?? 0;
  const limit = data?.limitMinutes ?? 240;
  const pct = Math.min(100, Math.round((today / limit) * 100));

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-3xl font-bold text-[#0D1117]">{formatTime(today)}</p>
          <p className="text-xs text-[#6B7280]">Tiempo de pantalla hoy</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-[#6B7280]">Límite</p>
          <p className="text-sm font-semibold text-[#0D1117]">{formatTime(limit)}</p>
        </div>
      </div>
      <div>
        <div className="flex justify-between text-xs text-[#6B7280] mb-1">
          <span>Usado</span>
          <span>{pct}%</span>
        </div>
        <div
          className="h-2 rounded-full bg-[#E2E8F0]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 90
                ? 'bg-red-500'
                : pct >= 70
                  ? 'bg-[#C9A227]'
                  : 'bg-[#1A5F1A]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      {data && (
        <p className="text-xs text-[#6B7280]">
          Promedio semanal:{' '}
          <span className="font-medium text-[#0D1117]">
            {formatTime(data.weeklyAverageMinutes)}
          </span>
        </p>
      )}
    </div>
  );
}
