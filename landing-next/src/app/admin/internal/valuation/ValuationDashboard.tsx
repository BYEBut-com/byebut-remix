'use client';

/**
 * Dashboard de valuación — Ground Truth Engine.
 *
 * Consume /api/v1/ground-truth/* (Express → reports/ + Supabase):
 *   GET  /projects              → tenants con valuación
 *   GET  /latest?project=X      → metrics + valuation canónicos
 *   GET  /snapshots?project=X   → lista de corridas
 *   GET  /snapshots/:run_id     → snapshot completo (salud de sensores)
 *   GET  /history?project=X     → historial (Supabase; 503 hasta migración)
 *   POST /run                   → dispara collect.mjs (async)
 *
 * Principio del engine: cada número declara su provenance
 * (verified / claimed / dead). La UI lo muestra, no lo esconde.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/contexts/auth-store';
import { request } from '@/lib/api';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Metric {
  name: string;
  value: number | null;
  unit?: string;
  status: 'verified' | 'claimed' | 'dead' | string;
  source?: string;
  measured_at?: string;
}

interface ValuationLatest {
  schema?: string;
  project_id?: string;
  run_id?: string;
  measured_at?: string;
  git_sha?: string;
  metrics: Metric[];
  valuation: {
    replication_cost_usd?: { low: number; mid: number; high: number };
    business_dcf_usd?: {
      low?: number;
      mid?: number;
      high?: number;
      wedges?: Array<Record<string, unknown>>;
    };
    headline?: {
      floor_usd?: number;
      current_realizable_usd?: number;
      arr_measured_usd?: number | null;
      arr_measured_label?: string;
      scenario_seed_usd?: { low: number; mid: number; high: number };
      note?: string;
    };
    confidence?: Record<string, number>;
  };
}

interface SnapshotSummary {
  run_id: string;
  measured_at: string | null;
  git_sha: string | null;
  size_bytes: number;
  file: string;
}

interface SensorHealth {
  metrics_total?: number;
  by_status?: Record<string, number>;
  deploy?: { status?: string; up?: number; total?: number } | { status?: string; reason?: string };
  market?:
    | { status?: string; sources?: number; queries_ok?: number }
    | { status?: string; reason?: string };
  ip?:
    | { status?: string; novelty_delta?: number; fto_risk?: string }
    | { status?: string; reason?: string };
  billing?: { arr_usd?: number; mrr_usd?: number } | { status?: string; reason?: string };
}

interface SnapshotDetail {
  run_id?: string;
  repo?: { total_lines?: number; total_files?: number; test_files?: number };
  sensor_health?: SensorHealth;
  engine?: { status?: string; sloc?: number | null; reason?: string };
}

interface ProjectRow {
  project_id: string;
  latest_run_id?: string;
  latest_measured_at?: string;
  confidence_overall?: number | null;
  floor_usd?: number | null;
  scenario_seed_mid_usd?: number | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const usd = (n?: number | null, digits = 0) =>
  n == null
    ? '—'
    : n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: digits,
      });

const STATUS_STYLE: Record<string, string> = {
  verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  claimed: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  dead: 'bg-red-500/15 text-red-300 border-red-500/30',
  degraded: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  skipped: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  unavailable: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  const cls = STATUS_STYLE[status] ?? 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}
    >
      {status}
    </span>
  );
}

function Card({
  title,
  children,
  className = '',
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-white/[0.08] bg-white/[0.03] p-5 ${className}`}>
      {title && <h3 className="mb-3 text-sm font-semibold text-slate-200">{title}</h3>}
      {children}
    </section>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function ValuationDashboard() {
  const { isAuthenticated } = useAuthStore();

  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [project, setProject] = useState('default');
  const [latest, setLatest] = useState<ValuationLatest | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [snapshotDetail, setSnapshotDetail] = useState<SnapshotDetail | null>(null);
  const [history, setHistory] = useState<Array<Record<string, unknown>> | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    const res = await request<{ projects?: ProjectRow[]; source?: string }>(
      'GET',
      '/api/v1/ground-truth/projects',
      undefined,
      { cache: false }
    );
    if (res.data?.projects?.length) {
      setProjects(res.data.projects);
      setProject((p) =>
        res.data!.projects!.some((x) => x.project_id === p) ? p : res.data!.projects![0].project_id
      );
    } else {
      setProjects([{ project_id: 'default' }]);
    }
  }, []);

  const loadProjectData = useCallback(async (p: string) => {
    setLoading(true);
    setError(null);
    try {
      const [latestRes, snapsRes, histRes] = await Promise.all([
        request<ValuationLatest>('GET', '/api/v1/ground-truth/latest', undefined, {
          queryParams: { project: p },
          cache: false,
        }),
        request<{ snapshots?: SnapshotSummary[] }>(
          'GET',
          '/api/v1/ground-truth/snapshots',
          undefined,
          { queryParams: { project: p }, cache: false }
        ),
        request<{ history?: Array<Record<string, unknown>> }>(
          'GET',
          '/api/v1/ground-truth/history',
          undefined,
          { queryParams: { project: p, limit: 25 }, cache: false }
        ),
      ]);

      if (latestRes.error && !latestRes.data) {
        setError(latestRes.error);
        setLatest(null);
      } else {
        setLatest(latestRes.data);
      }
      setSnapshots(snapsRes.data?.snapshots ?? []);

      // Snapshot más reciente para salud de sensores (la lista viene ordenada)
      const newest = snapsRes.data?.snapshots?.[snapsRes.data.snapshots.length - 1];
      const runId = newest?.run_id ?? latestRes.data?.run_id;
      if (runId) {
        const snapRes = await request<SnapshotDetail>(
          'GET',
          `/api/v1/ground-truth/snapshots/${encodeURIComponent(runId)}`,
          undefined,
          { queryParams: { project: p }, cache: false }
        );
        setSnapshotDetail(snapRes.data ?? null);
      } else {
        setSnapshotDetail(null);
      }

      if (histRes.data?.history) {
        setHistory(histRes.data.history);
        setHistoryError(null);
      } else {
        setHistory(null);
        setHistoryError(
          histRes.error || 'sin historial (aplicar migración ground_truth_snapshots)'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadProjects();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && project) loadProjectData(project);
  }, [isAuthenticated, project]);

  const triggerRun = async () => {
    setRunning(true);
    const res = await request('POST', '/api/v1/ground-truth/run', { engine: false });
    setRunning(false);
    if (res.error) {
      setError(res.error);
    } else {
      // La corrida es async (~1-2 min): avisar y recargar en 90s
      setTimeout(() => loadProjectData(project), 90_000);
    }
  };

  const v = latest?.valuation;
  const headline = v?.headline;
  const health = snapshotDetail?.sensor_health;
  const statusCounts = health?.by_status ?? {};

  const wedges = useMemo(() => {
    const w = v?.business_dcf_usd?.wedges;
    return Array.isArray(w) ? w : [];
  }, [v]);

  const repo = snapshotDetail?.repo;

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-white">No autenticado</h1>
          <p className="mb-4 text-slate-400">Debes iniciar sesión para ver la valuación</p>
          <Link href="/auth" className="text-emerald-500 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Valuación del proyecto</h1>
          <p className="mt-1 text-sm text-slate-400">
            Ground Truth Engine — métricas con provenance verified/claimed/dead
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-slate-200"
            aria-label="Proyecto"
          >
            {projects.map((p) => (
              <option key={p.project_id} value={p.project_id}>
                {p.project_id}
              </option>
            ))}
          </select>
          <button
            onClick={triggerRun}
            disabled={running}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {running ? 'Disparando…' : 'Recalcular (sin motor TS)'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && !latest ? (
        <div className="py-16 text-center text-slate-400">Cargando valuación…</div>
      ) : !latest ? (
        <Card>
          <p className="text-slate-400">
            Sin valuación para <code className="text-slate-300">{project}</code>. Corré el engine:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-black/40 p-4 text-xs text-slate-300">
            {`node scripts/ground-truth/collect.mjs --project ${project}`}
          </pre>
        </Card>
      ) : (
        <>
          {/* Meta */}
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400">
            <span>
              run <code className="text-slate-300">{latest.run_id}</code>
            </span>
            <span>{latest.measured_at ? new Date(latest.measured_at).toLocaleString() : '—'}</span>
            <span>
              git <code className="text-slate-300">{latest.git_sha ?? '—'}</code>
            </span>
            {repo && (
              <span>
                {repo.total_lines?.toLocaleString('en-US')} líneas ·{' '}
                {repo.total_files?.toLocaleString('en-US')} archivos
                {repo.test_files != null && ` · ${repo.test_files} tests`}
              </span>
            )}
            {snapshotDetail?.engine && (
              <span>
                motor TS: <StatusBadge status={snapshotDetail.engine.status} />
              </span>
            )}
          </div>

          {/* Headline cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card title="Piso de replicación">
              <div className="text-2xl font-bold text-white">{usd(headline?.floor_usd)}</div>
              <div className="mt-1 text-xs text-slate-400">costo de rehacer el código wired</div>
              {v?.replication_cost_usd && (
                <div className="mt-2 text-[11px] text-slate-500">
                  rango {usd(v.replication_cost_usd.low)} – {usd(v.replication_cost_usd.high)}
                </div>
              )}
            </Card>
            <Card title="Valor realizable hoy">
              <div className="text-2xl font-bold text-white">
                {usd(headline?.current_realizable_usd)}
              </div>
              <div className="mt-1 text-xs text-slate-400">DCF de wedges activos</div>
            </Card>
            <Card title="Escenario seed">
              <div className="text-2xl font-bold text-emerald-400">
                {usd(headline?.scenario_seed_usd?.mid)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                piso + negocio si hay GTM · rango {usd(headline?.scenario_seed_usd?.low)} –{' '}
                {usd(headline?.scenario_seed_usd?.high)}
              </div>
            </Card>
            <Card title="ARR medido">
              <div className="text-2xl font-bold text-white">{usd(headline?.arr_measured_usd)}</div>
              <div className="mt-1 text-xs text-slate-400">
                {headline?.arr_measured_label ?? 'no medido'}
              </div>
            </Card>
          </div>

          {headline?.note && <p className="text-xs text-slate-500">{headline.note}</p>}

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Salud de sensores */}
            <Card title="Sensores" className="lg:col-span-1">
              {health ? (
                <div className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(statusCounts).map(([s, n]) => (
                      <StatusBadge key={s} status={s} />
                    ))}
                    <span className="self-center text-xs text-slate-400">
                      {health.metrics_total ?? 0} métricas
                    </span>
                  </div>
                  {health.deploy && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Deploy live</span>
                      <span className="flex items-center gap-2">
                        {'up' in health.deploy && health.deploy.total != null && (
                          <span className="text-slate-300">
                            {health.deploy.up}/{health.deploy.total} UP
                          </span>
                        )}
                        <StatusBadge status={health.deploy.status} />
                      </span>
                    </div>
                  )}
                  {health.market && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Market data</span>
                      <span className="flex items-center gap-2">
                        {'sources' in health.market && health.market.sources != null && (
                          <span className="text-slate-300">{health.market.sources} fuentes</span>
                        )}
                        <StatusBadge status={health.market.status} />
                      </span>
                    </div>
                  )}
                  {health.ip && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">IP / novelty</span>
                      <span className="flex items-center gap-2">
                        {'novelty_delta' in health.ip && health.ip.novelty_delta != null && (
                          <span className="text-slate-300">
                            novelty {Number(health.ip.novelty_delta).toFixed(2)}
                          </span>
                        )}
                        {'fto_risk' in health.ip && health.ip.fto_risk && (
                          <span className="text-slate-300">FTO {health.ip.fto_risk}</span>
                        )}
                        <StatusBadge status={health.ip.status} />
                      </span>
                    </div>
                  )}
                  {health.billing && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Billing live</span>
                      <span className="flex items-center gap-2">
                        {'arr_usd' in health.billing && health.billing.arr_usd != null && (
                          <span className="text-slate-300">ARR {usd(health.billing.arr_usd)}</span>
                        )}
                        <StatusBadge status={(health.billing as { status?: string }).status} />
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Sin detalle de sensores (snapshot no disponible).
                </p>
              )}

              {/* Confianza */}
              {v?.confidence && (
                <div className="mt-4 border-t border-white/[0.06] pt-3">
                  <div className="mb-2 text-xs font-medium text-slate-400">Confianza</div>
                  <div className="space-y-1.5">
                    {Object.entries(v.confidence).map(([k, val]) => (
                      <div key={k} className="flex items-center gap-2 text-xs">
                        <span className="w-24 truncate text-slate-400">{k}</span>
                        <div className="h-1.5 flex-1 rounded bg-white/[0.06]">
                          <div
                            className="h-1.5 rounded bg-emerald-500"
                            style={{ width: `${Math.round((val ?? 0) * 100)}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-slate-300">
                          {Math.round((val ?? 0) * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Wedges DCF */}
            <Card title="Wedges de monetización (DCF)" className="lg:col-span-2">
              {wedges.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-left text-xs text-slate-400">
                        <th className="pb-2 pr-4 font-medium">Wedge</th>
                        <th className="pb-2 pr-4 font-medium">Estado</th>
                        <th className="pb-2 pr-4 font-medium">Origen</th>
                        <th className="pb-2 pr-4 text-right font-medium">Año 1</th>
                        <th className="pb-2 pr-4 text-right font-medium">Año 2</th>
                        <th className="pb-2 pr-4 text-right font-medium">Año 3</th>
                        <th className="pb-2 font-medium">Nota</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wedges.map((w: any, i: number) => (
                        <tr
                          key={w.name ?? i}
                          className="border-b border-white/[0.04] last:border-0"
                        >
                          <td className="py-2.5 pr-4 font-medium text-slate-200">
                            {w.name}
                            {Array.isArray(w.status_audit?.warnings) &&
                              w.status_audit.warnings.length > 0 && (
                                <span
                                  className="ml-2 text-amber-400"
                                  title={
                                    w.status_audit.warnings.join(', ') +
                                    (w.status_audit.suggested &&
                                    w.status_audit.suggested !== w.status
                                      ? ` — sugerido: ${w.status_audit.suggested}`
                                      : '')
                                  }
                                >
                                  ⚠
                                </span>
                              )}
                          </td>
                          <td className="py-2.5 pr-4">
                            <StatusBadge status={w.status} />
                          </td>
                          <td className="py-2.5 pr-4">
                            <span
                              className={`text-[11px] ${w.origin === 'auto' ? 'text-sky-300' : 'text-slate-500'}`}
                            >
                              {w.origin === 'auto' ? 'auto' : 'config'}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-right text-slate-300">
                            {usd(w.arr_y1?.mid, 0)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-slate-300">
                            {usd(w.arr_y2?.mid, 0)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-slate-300">
                            {usd(w.arr_y3?.mid, 0)}
                          </td>
                          <td className="py-2.5 text-xs text-slate-500">{w.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Sin wedges en la valuación (proyecto sin config de monetización).
                </p>
              )}
              {v?.business_dcf_usd && (
                <div className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
                  DCF total wedges:{' '}
                  <span className="text-slate-200">{usd(v.business_dcf_usd.mid)}</span> (rango{' '}
                  {usd(v.business_dcf_usd.low)} – {usd(v.business_dcf_usd.high)})
                </div>
              )}
            </Card>
          </div>

          {/* Métricas canónicas */}
          <Card title={`Métricas canónicas (${latest.metrics.length}) — ordenadas por status`}>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#0B0F19]">
                  <tr className="border-b border-white/[0.08] text-left text-xs text-slate-400">
                    <th className="pb-2 pr-4 font-medium">Métrica</th>
                    <th className="pb-2 pr-4 text-right font-medium">Valor</th>
                    <th className="pb-2 pr-4 font-medium">Status</th>
                    <th className="pb-2 font-medium">Fuente</th>
                  </tr>
                </thead>
                <tbody>
                  {[...latest.metrics]
                    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'verified' ? -1 : 1))
                    .map((m) => (
                      <tr key={m.name} className="border-b border-white/[0.04] last:border-0">
                        <td className="py-2 pr-4 font-mono text-xs text-slate-300">{m.name}</td>
                        <td className="py-2 pr-4 text-right text-slate-200">
                          {m.value == null
                            ? '—'
                            : typeof m.value === 'number' && m.unit === 'usd'
                              ? usd(m.value)
                              : m.value.toLocaleString('en-US')}
                        </td>
                        <td className="py-2 pr-4">
                          <StatusBadge status={m.status} />
                        </td>
                        <td className="py-2 text-xs text-slate-500">{m.source}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Historial */}
          <Card title="Historial de corridas">
            {historyError ? (
              <p className="text-xs text-slate-500">{historyError}</p>
            ) : history && history.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-left text-xs text-slate-400">
                      <th className="pb-2 pr-4 font-medium">Medido</th>
                      <th className="pb-2 pr-4 font-medium">Run</th>
                      <th className="pb-2 pr-4 font-medium">Git</th>
                      <th className="pb-2 pr-4 text-right font-medium">Confianza</th>
                      <th className="pb-2 pr-4 text-right font-medium">Piso</th>
                      <th className="pb-2 pr-4 text-right font-medium">Escenario</th>
                      <th className="pb-2 text-right font-medium">ARR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h: any) => (
                      <tr key={h.run_id} className="border-b border-white/[0.04] last:border-0">
                        <td className="py-2 pr-4 text-xs text-slate-300">
                          {h.measured_at ? new Date(h.measured_at).toLocaleString() : '—'}
                        </td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-400">{h.run_id}</td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-500">{h.git_sha}</td>
                        <td className="py-2 pr-4 text-right text-slate-300">
                          {h.confidence_overall != null
                            ? `${Math.round(h.confidence_overall * 100)}%`
                            : '—'}
                        </td>
                        <td className="py-2 pr-4 text-right text-slate-300">{usd(h.floor_usd)}</td>
                        <td className="py-2 pr-4 text-right text-slate-300">
                          {usd(h.scenario_seed_mid_usd)}
                        </td>
                        <td className="py-2 text-right text-slate-300">
                          {usd(h.arr_measured_usd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Sin corridas registradas.</p>
            )}
          </Card>
        </>
      )}

      {/* Snapshots recientes */}
      {snapshots.length > 0 && (
        <Card title={`Snapshots (${snapshots.length})`}>
          <ul className="space-y-1 text-xs text-slate-400">
            {snapshots
              .slice(-5)
              .reverse()
              .map((s) => (
                <li key={s.file} className="flex justify-between">
                  <span className="font-mono">{s.run_id}</span>
                  <span>{s.measured_at ? new Date(s.measured_at).toLocaleString() : '—'}</span>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
