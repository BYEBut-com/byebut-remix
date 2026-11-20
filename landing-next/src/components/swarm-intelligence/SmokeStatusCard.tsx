'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface SmokeProbeResult {
  agent: string;
  ok: boolean;
  wall_ms?: number;
  error?: string | null;
}

interface SmokeReport {
  total: number;
  passed: number;
  failed: number;
  wall_ms?: number;
  timestamp?: string;
  results?: SmokeProbeResult[];
}

/**
 * Estado del smoke runner de :8084 — sondas mínimas por agente
 * `delegates_http`. El scheduler las corre cada 15min (o manual vía
 * POST /smoke) y este card lee el último reporte cacheado.
 */
export function SmokeStatusCard() {
  const [report, setReport] = useState<SmokeReport | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/smoke/last');
      if (res.ok) setReport(await res.json());
      else if (res.status === 404) setReport(null);
    } catch {
      // sidecar caído o proxy sin auth — el card muestra "sin datos"
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const iv = setInterval(load, 30_000);
    return () => clearInterval(iv);
  }, [load]);

  const failedAgents = (report?.results ?? []).filter((r) => !r.ok);
  const ageMin = report?.timestamp
    ? Math.max(0, Math.round((Date.now() - new Date(report.timestamp).getTime()) / 60_000))
    : null;

  const tone =
    !loaded || report === null
      ? 'border-white/10 bg-white/[0.03] text-slate-400'
      : report.failed === 0
        ? 'border-emerald-500/25 bg-emerald-500/10'
        : 'border-rose-500/25 bg-rose-500/10';

  return (
    <div className={`rounded-xl border p-4 ${tone}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide opacity-80">
          🔌 Wiring delegates_http (smoke)
        </p>
        {report && (
          <span className="text-[11px] opacity-70">hace {ageMin === 0 ? '<1' : ageMin} min</span>
        )}
      </div>

      {!loaded ? (
        <p className="mt-2 text-sm text-slate-500">Cargando…</p>
      ) : report !== null ? (
        <>
          <p className="mt-2 text-2xl font-semibold text-white">
            {report.failed === 0 ? '✅' : '❌'} {report.passed}/{report.total} OK
          </p>
          <p className="mt-1 text-xs opacity-75">
            {report.failed} fallida{report.failed === 1 ? '' : 's'}
            {report.wall_ms != null ? ` · corrida en ${(report.wall_ms / 1000).toFixed(1)}s` : ''}
          </p>
          {failedAgents.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {failedAgents.map((r) => (
                <span
                  key={r.agent}
                  title={r.error ?? ''}
                  className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-300"
                >
                  {r.agent}
                </span>
              ))}
            </div>
          )}
        </>
      ) : null}

      {loaded && report === null && (
        <p className="mt-2 text-xs opacity-70">
          Sin corridas aún — el scheduler las dispara cada 15min o usá el botón Test wiring en
          Delegación de agentes.
        </p>
      )}
    </div>
  );
}
