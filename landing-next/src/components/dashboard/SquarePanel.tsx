/**
 * SquarePanel — dashboard del ByeBut Square (Escuadra).
 *
 * La escuadra mide conformidad estructural: ¿lo construido está "en
 * escuadra"? código ↔ contratos ↔ docs ↔ config ↔ schema.
 *
 * Muestra:
 *  - squareness global (0-100) + estado (square/crooked/critical)
 *  - checks expandibles con findings y evidencia
 *  - edad de cada reporte fuente
 *
 * Fuente: GET /api/v1/square/state (Express → Square Engine).
 * READ-ONLY: la escuadra mide, no actúa — las acciones son del Compass.
 */

'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  OctagonX,
  RefreshCw,
  Ruler,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos (espejo de server/services/square/types.ts) ─────────────────

interface SquareFinding {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  evidence: string;
}

interface SquareCheck {
  id: string;
  label: string;
  status: 'ok' | 'degraded' | 'down' | 'unknown';
  score: number;
  weight: number;
  findings: SquareFinding[];
  source: string;
  report_age_hours?: number;
  duration_ms?: number;
}

interface SquareForecast {
  squareness: {
    current: number;
    predicted: number | null;
    delta: number | null;
    trend_per_sweep: number | null;
    confidence: number | null;
    status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
    points_used: number;
  };
  degrading_checks: { id: string; delta: number; status: string }[];
  improving_checks: { id: string; delta: number; status: string }[];
  status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
  points_used: number;
  horizon_sweeps: number;
}

interface SquareState {
  generated_at: string;
  sweep_duration_ms: number;
  squareness: number;
  status: 'square' | 'minor_deviation' | 'crooked' | 'critical';
  checks: SquareCheck[];
  findings_total: { info: number; warning: number; critical: number };
  checks_unknown: number;
  forecast?: SquareForecast;
}

const STATUS_META: Record<
  SquareState['status'],
  { label: string; cls: string; icon: typeof CheckCircle2 }
> = {
  square: {
    label: 'EN ESCUADRA',
    cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
    icon: CheckCircle2,
  },
  minor_deviation: {
    label: 'DESVIACIÓN MENOR',
    cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
    icon: AlertTriangle,
  },
  crooked: {
    label: 'TORCIDO',
    cls: 'text-orange-300 border-orange-500/40 bg-orange-500/10',
    icon: AlertTriangle,
  },
  critical: {
    label: 'CRÍTICO',
    cls: 'text-red-300 border-red-500/40 bg-red-500/10',
    icon: OctagonX,
  },
};

const CHECK_STATUS_CLS: Record<SquareCheck['status'], string> = {
  ok: 'text-emerald-300',
  degraded: 'text-amber-300',
  down: 'text-red-300',
  unknown: 'text-slate-500',
};

const SEV_CLS: Record<SquareFinding['severity'], string> = {
  info: 'text-sky-300 border-sky-500/30',
  warning: 'text-amber-300 border-amber-500/30',
  critical: 'text-red-300 border-red-500/30',
};

function squarenessColor(score: number): string {
  if (score >= 90) return 'text-emerald-300';
  if (score >= 70) return 'text-amber-300';
  if (score >= 40) return 'text-orange-300';
  return 'text-red-300';
}

export default function SquarePanel() {
  const [state, setState] = useState<SquareState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openCheck, setOpenCheck] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await authenticatedFetch('/api/v1/square/state');
      if (res.ok) setState(await res.json());
    } catch {
      /* silencioso — el panel muestra último estado */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (!autoRefresh) return;
    const t = setInterval(() => load(), 60_000);
    return () => clearInterval(t);
  }, [load, autoRefresh]);

  const sweep = async () => {
    setRefreshing(true);
    try {
      const res = await authenticatedFetch('/api/v1/square/sweep', { method: 'POST' });
      if (res.ok) setState(await res.json());
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !state) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="p-6 text-slate-400">
        Escuadra no disponible — el endpoint /api/v1/square/state no responde.
      </div>
    );
  }

  const meta = STATUS_META[state.status];
  const StatusIcon = meta.icon;

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Ruler className="w-7 h-7 text-emerald-400" />
            ByeBut Escuadra
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            Conformidad estructural: código ↔ contratos ↔ docs ↔ config ↔ schema
            <span className="text-slate-500">
              {' '}
              · sweep {state.sweep_duration_ms}ms ·{' '}
              {new Date(state.generated_at).toLocaleTimeString()}
              {state.checks_unknown > 0 && ` · ${state.checks_unknown} checks sin fuente`}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              autoRefresh
                ? 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10'
                : 'border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            auto: {autoRefresh ? 'on' : 'off'}
          </button>
          <button
            onClick={sweep}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-slate-700 text-slate-300 hover:bg-slate-800/50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            sweep
          </button>
        </div>
      </div>

      {/* Score global */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <div className="flex items-center gap-8 flex-wrap">
          <div className="text-center">
            <div className={`text-6xl font-bold ${squarenessColor(state.squareness)}`}>
              {state.squareness}
            </div>
            <div className="text-xs text-slate-500 mt-1">squareness / 100</div>
          </div>
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium ${meta.cls}`}
          >
            <StatusIcon className="w-4 h-4" />
            {meta.label}
          </div>
          <div className="flex gap-6 text-sm">
            <div>
              <span className="text-slate-500">findings </span>
              <span className="text-sky-300">{state.findings_total.info}</span>
              {' · '}
              <span className="text-amber-300">{state.findings_total.warning}</span>
              {' · '}
              <span className="text-red-300">{state.findings_total.critical}</span>
            </div>
          </div>
        </div>
        {state.forecast && state.forecast.status !== 'insufficient_data' && (
          <div className="mt-4 pt-4 border-t border-slate-800 flex items-center gap-6 flex-wrap text-xs">
            <span className="text-slate-500">
              forecast ({state.forecast.horizon_sweeps} sweeps, {state.forecast.points_used} puntos
              {state.forecast.squareness.confidence !== null &&
                `, confianza ${(state.forecast.squareness.confidence * 100).toFixed(0)}%`}
              )
            </span>
            {state.forecast.squareness.predicted !== null && (
              <span className="text-slate-300">
                squareness →{' '}
                <span
                  className={
                    (state.forecast.squareness.delta ?? 0) >= 0
                      ? 'text-emerald-300'
                      : 'text-red-300'
                  }
                >
                  {state.forecast.squareness.predicted}
                </span>{' '}
                <span className="text-slate-500">
                  ({(state.forecast.squareness.delta ?? 0) >= 0 ? '+' : ''}
                  {state.forecast.squareness.delta})
                </span>
              </span>
            )}
            {state.forecast.degrading_checks.length > 0 && (
              <span className="text-amber-300/90">
                checks en baja:{' '}
                {state.forecast.degrading_checks
                  .slice(0, 4)
                  .map((c) => `${c.id} (${c.delta})`)
                  .join(', ')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Checks */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 divide-y divide-slate-800">
        {state.checks.map((c) => {
          const open = openCheck === c.id;
          return (
            <div key={c.id}>
              <button
                onClick={() => setOpenCheck(open ? null : c.id)}
                className="w-full flex items-center gap-4 px-5 py-3.5 hover:bg-slate-800/30 transition-colors text-left"
              >
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-slate-200 truncate">{c.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{c.source}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-sm font-mono ${CHECK_STATUS_CLS[c.status]}`}>
                    {c.status === 'unknown' ? 'sin fuente' : `${c.score}/100`}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {c.report_age_hours !== undefined &&
                      `reporte hace ${Math.round(c.report_age_hours)}h · `}
                    {c.findings.length} findings
                  </div>
                </div>
              </button>
              {open && (
                <div className="px-5 pb-4 pt-1 space-y-2">
                  {c.findings.length === 0 && (
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <CircleHelp className="w-3.5 h-3.5" /> sin findings — en escuadra
                    </div>
                  )}
                  {c.findings.map((f) => (
                    <div key={f.id} className="text-xs">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-medium mr-2 ${SEV_CLS[f.severity]}`}
                      >
                        {f.severity}
                      </span>
                      <span className="text-slate-300">{f.title}</span>
                      {f.detail && <span className="text-slate-500"> — {f.detail}</span>}
                      <div className="text-[10px] text-slate-600 ml-1 mt-0.5 font-mono">
                        {f.evidence}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
