'use client';

/**
 * CompassSummaryCard — vitrina del ByeBut Compass en el dashboard principal.
 *
 * Solo se renderiza para internal admins (app_metadata.role admin/super_admin).
 * Muestra el rumbo + los 4 scores + gaps críticos y linkea al Control Center.
 * Fetch: GET /api/v1/compass/state (admin-only en Express).
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Compass, RefreshCw } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { useAuthStore } from '@/contexts/auth-store';
import { isInternalAdminRole } from '@/lib/modules';

interface CompassField {
  id: string;
  label: string;
  score: number;
  status: string;
}

interface CompassState {
  heading: { direction: string; label: string };
  fields: CompassField[];
  gaps: { severity: string }[];
  mode: string;
  generated_at: string;
}

const FIELD_COLORS: Record<string, string> = {
  connect: 'text-sky-400',
  community: 'text-orange-400',
  coproduce: 'text-amber-400',
  innovate: 'text-emerald-400',
};

export function CompassSummaryCard() {
  const { user, isAuthenticated } = useAuthStore();
  const [state, setState] = useState<CompassState | null>(null);
  const [loading, setLoading] = useState(true);

  const admin = isInternalAdminRole(user);

  useEffect(() => {
    if (!isAuthenticated || !admin) {
      setLoading(false);
      return;
    }
    let alive = true;
    authenticatedFetch('/api/v1/compass/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive) setState(data);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isAuthenticated, admin]);

  if (!admin || loading || !state) return null;

  const critical = state.gaps.filter((g) => g.severity === 'critical').length;

  return (
    <Link
      href="/dashboard/system"
      className="block rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.07] to-[#151B2E] p-5 hover:border-emerald-500/50 transition-colors"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-emerald-400" />
          <span className="font-semibold text-white text-sm">ByeBut Compass</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-400 uppercase">
            {state.mode}
          </span>
        </div>
        <span className="text-xs text-slate-500">{state.heading.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {state.fields.map((f) => (
          <div key={f.id} className="text-center">
            <div className={`text-lg font-bold ${FIELD_COLORS[f.id] ?? 'text-slate-300'}`}>
              {f.score}
            </div>
            <div className="text-[9px] text-slate-500 leading-tight line-clamp-2">{f.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px]">
        <span className={critical > 0 ? 'text-red-400' : 'text-slate-500'}>
          {critical > 0 ? `${critical} gaps críticos` : 'sin gaps críticos'}
        </span>
        <span className="text-emerald-400 flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> Control Center →
        </span>
      </div>
    </Link>
  );
}
