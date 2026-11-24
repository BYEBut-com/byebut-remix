'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface ScreenTimeData {
  todayMinutes: number;
  weeklyAverageMinutes: number;
}

function formatTime(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}

/**
 * ScreenTimeWidget - tiempo de pantalla real del usuario.
 *
 * Fuente: GET /api/v1/dashboard/stats → screen_time_logs (user_id, date, minutes).
 * (/api/dashboard/stats es account-scoped y exige account_id — no usar acá.)
 * No hay "límite diario" configurado a nivel cuenta todavía — la barra muestra
 * el uso de hoy vs el promedio semanal como referencia, sin inventar un tope.
 * Sin datos o sin sesión → estado vacío honesto.
 */
export function ScreenTimeWidget(_props: { accountId?: string }) {
  const [data, setData] = useState<ScreenTimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const { session } = useAuth();
  const accessToken = session?.access_token;

  // /api/dashboard/stats es user-scoped (requireAuth) — no necesita account_id.
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accessToken) {
      setLoading(false);
      setError(true);
      return;
    }
    fetch(`${apiUrl}/api/v1/dashboard/stats`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error('API error');
        return r.json();
      })
      .then((d) => {
        if (
          d?.screenTime &&
          typeof d.screenTime.todayMinutes === 'number' &&
          typeof d.screenTime.weeklyAverageMinutes === 'number'
        ) {
          setData({
            todayMinutes: d.screenTime.todayMinutes,
            weeklyAverageMinutes: d.screenTime.weeklyAverageMinutes,
          });
          setError(false);
        } else {
          setError(true);
        }
      })
      .catch((err) => {
        console.error('[ScreenTimeWidget] Error fetching data:', err);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (loading) return <Skeleton className="h-24 w-full" />;

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80px] text-center gap-2">
        <AlertCircle className="h-8 w-8 text-slate-500" />
        <p className="text-sm text-slate-400">
          {accessToken
            ? 'Tiempo de pantalla no disponible.'
            : 'Iniciá sesión para ver tu tiempo de pantalla.'}
        </p>
      </div>
    );
  }

  const today = data.todayMinutes;
  const avg = data.weeklyAverageMinutes;
  // Barra comparativa: hoy vs promedio semanal (100% = igual al promedio).
  const pct = avg > 0 ? Math.min(100, Math.round((today / avg) * 100)) : today > 0 ? 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-3xl font-bold text-white">{formatTime(today)}</p>
          <p className="text-xs text-slate-400">Tiempo de pantalla hoy</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-slate-400">Promedio semanal</p>
          <p className="text-sm font-semibold text-slate-200">{formatTime(avg)}/día</p>
        </div>
      </div>
      <div>
        <div className="flex justify-between text-xs text-slate-400 mb-1">
          <span>Hoy vs promedio</span>
          <span>{pct}%</span>
        </div>
        <div
          className="h-2 rounded-full bg-white/[0.08]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 150 ? 'bg-red-500' : pct >= 110 ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Promedio diario (7 días):{' '}
        <span className="font-medium text-slate-200">{formatTime(avg)}</span>
      </p>
    </div>
  );
}
