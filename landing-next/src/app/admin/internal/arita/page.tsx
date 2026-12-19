'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { useAuthStore } from '@/contexts/auth-store';
import Link from 'next/link';

/**
 * Arita — panel interno del orquestador-verificable (docs/ARITA_SPEC.md).
 * Muestra el scoreboard del cronómetro (scripts/arita-bench.mjs), los runs
 * con budget-vs-real y los commitments del entropy beacon.
 * Proxy: /api/v1/arita/* (auth admin JWT o service key).
 */

type SidecarRow = {
  port: number;
  ok: boolean;
  ms?: number;
  p50_ms?: number | null;
  p95_ms?: number | null;
  max_ms?: number | null;
  fail?: number;
  last_error?: string | null;
};
type Scoreboard = {
  timestamp: string;
  runs_per_probe: number;
  reflejos?: Record<string, SidecarRow>;
  sweep?: {
    tick_wall_ms: number;
    up: number;
    total: number;
    skew_ms: number | null;
    slowest?: { name: string; ms: number };
  };
  cerebro?: {
    skipped?: string;
    error?: string;
    passed?: number;
    total?: number;
    wall_ms?: number;
    agent_p50_ms?: number | null;
    agent_p95_ms?: number | null;
    agent_max_ms?: number | null;
    agents?: { agent: string; ok: boolean; wall_ms: number | null; error?: string | null }[];
  };
  web?: {
    express?: { p50_ms: number | null; p95_ms: number | null; fail: number };
    landing?: { port?: number; ok?: boolean; status?: number; ms?: number; error?: string };
  };
  datos?: Record<string, { p50_ms: number | null; p95_ms: number | null; fail: number }>;
};
type Run = {
  ts: string;
  task_type: string;
  agent_name?: string | null;
  status: string;
  wall_ms?: number;
  budget_ms?: number;
  over_budget?: boolean;
  http_status?: number;
};
type Commitment = {
  id: string;
  context: string;
  commitment: string;
  beacon_pulse_id?: string;
  ts: string;
  revealed?: boolean;
};

async function api(path: string, init?: RequestInit) {
  const res = await authenticatedFetch(`/api/v1/arita/${path.replace(/^\//, '')}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || body.message || `HTTP ${res.status}`);
  return body;
}

const card = 'rounded-xl border border-slate-800 bg-slate-900/60 p-4';
const th = 'text-left text-xs font-medium uppercase tracking-wide text-slate-500 px-3 py-2';
const td = 'px-3 py-2 text-sm text-slate-300';

export default function AritaPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [status, setStatus] = useState<any>(null);
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [benchMsg, setBenchMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, sb, r, c] = await Promise.all([
        api('status'),
        api('scoreboard').catch(() => null),
        api('runs?limit=20').catch(() => ({ runs: [] })),
        api('entropy/commitments?limit=10').catch(() => ({ commitments: [] })),
      ]);
      setStatus(s);
      setScoreboard(sb);
      setRuns(r.runs ?? []);
      setCommitments(c.commitments ?? []);
      setError('');
    } catch (e: any) {
      setError(e?.message || 'Error cargando Arita');
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  const runBench = async (quick: boolean) => {
    setBusy(true);
    setBenchMsg('');
    try {
      await api(`bench${quick ? '?mode=quick' : ''}`, { method: 'POST' });
      setBenchMsg(
        quick
          ? 'Bench rápido corriendo (~10s)…'
          : 'Bench completo corriendo (~1-2min, incluye smoke de 74 agentes)…'
      );
      setTimeout(load, quick ? 15_000 : 130_000);
    } catch (e: any) {
      setBenchMsg(`Error: ${e?.message}`);
    } finally {
      setBusy(false);
    }
  };

  const appRole = user?.app_metadata?.role as string | undefined;
  const isAdmin = appRole === 'admin' || appRole === 'super_admin';

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <Link href="/auth" className="text-emerald-500 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Acceso Restringido</h1>
          <p className="text-slate-400 mb-4">Panel interno de Arita — solo admins.</p>
          <Link href="/dashboard" className="text-emerald-500 hover:underline">
            Volver al Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const sidecarsUp = status?.sidecars?.up ?? 0;
  const sidecarsTotal = status?.sidecars?.total ?? 0;

  return (
    <div className="min-h-screen bg-[#0B0F19] p-6 text-slate-200">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Arita 🤖</h1>
            <p className="text-sm text-slate-400">
              Orquestador-verificable · spec <code>docs/ARITA_SPEC.md</code> · análisis{' '}
              <code>docs/ARITA_ROBOTICS_2026-12-19.md</code>
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => runBench(true)}
              disabled={busy}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-50"
            >
              Bench rápido
            </button>
            <button
              onClick={() => runBench(false)}
              disabled={busy}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium hover:bg-emerald-600 disabled:opacity-50"
            >
              Bench completo
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-900 bg-red-950/50 p-3 text-sm text-red-300">
            {error}
          </div>
        )}
        {benchMsg && (
          <div className="mb-4 rounded-lg border border-slate-700 bg-slate-800/60 p-3 text-sm text-slate-300">
            {benchMsg}
          </div>
        )}

        {/* Estado vivo */}
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className={card}>
            <div className="text-xs uppercase tracking-wide text-slate-500">Sidecars</div>
            <div className="mt-1 text-3xl font-bold">
              {sidecarsUp}
              <span className="text-lg text-slate-500">/{sidecarsTotal}</span>
            </div>
            <div className="text-xs text-slate-400">
              {status?.arita === 'online' ? 'Arita online' : '—'}
            </div>
          </div>
          <div className={card}>
            <div className="text-xs uppercase tracking-wide text-slate-500">Último bench</div>
            <div className="mt-1 text-lg font-semibold">
              {scoreboard ? new Date(scoreboard.timestamp).toLocaleString('es-UY') : 'sin corridas'}
            </div>
            <div className="text-xs text-slate-400">
              {scoreboard?.sweep ? `sweep skew ${scoreboard.sweep.skew_ms}ms` : ''}
            </div>
          </div>
          <div className={card}>
            <div className="text-xs uppercase tracking-wide text-slate-500">Entropy beacon</div>
            <div className="mt-1 text-3xl font-bold">{commitments.length}</div>
            <div className="text-xs text-slate-400">commitments registrados</div>
          </div>
        </div>

        {/* Reflejos */}
        {scoreboard?.reflejos && (
          <div className={`${card} mb-6`}>
            <h2 className="mb-3 text-lg font-semibold">Reflejos — latencia /health por sidecar</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className={th}>Sidecar</th>
                    <th className={th}>Puerto</th>
                    <th className={th}>p50 ms</th>
                    <th className={th}>p95 ms</th>
                    <th className={th}>max ms</th>
                    <th className={th}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(scoreboard.reflejos).map(([name, r]) => (
                    <tr key={name} className="border-b border-slate-800/50">
                      <td className={td}>{name}</td>
                      <td className={td}>{r.port}</td>
                      <td className={td}>{r.p50_ms ?? '—'}</td>
                      <td className={td}>{r.p95_ms ?? '—'}</td>
                      <td className={td}>{r.max_ms ?? '—'}</td>
                      <td className={td}>
                        {r.fail ? (
                          <span className="text-red-400">❌ {r.last_error ?? ''}</span>
                        ) : (
                          <span className="text-emerald-400">✅</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sweep + cerebro */}
        {scoreboard?.sweep && (
          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className={card}>
              <h2 className="mb-2 text-lg font-semibold">Sweep — tick simultáneo</h2>
              <p className="text-sm text-slate-300">
                {scoreboard.sweep.up}/{scoreboard.sweep.total} sidecars en{' '}
                {scoreboard.sweep.tick_wall_ms}ms ·{' '}
                <span className="font-semibold text-emerald-400">
                  skew {scoreboard.sweep.skew_ms}ms
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                más lento: {scoreboard.sweep.slowest?.name} ({scoreboard.sweep.slowest?.ms}ms)
              </p>
            </div>
            <div className={card}>
              <h2 className="mb-2 text-lg font-semibold">Cerebro — smoke de agentes</h2>
              {scoreboard.cerebro?.skipped ? (
                <p className="text-sm text-slate-400">omitido ({scoreboard.cerebro.skipped})</p>
              ) : scoreboard.cerebro?.error ? (
                <p className="text-sm text-red-400">{scoreboard.cerebro.error}</p>
              ) : (
                <p className="text-sm text-slate-300">
                  <span className="font-semibold text-emerald-400">
                    {scoreboard.cerebro?.passed}/{scoreboard.cerebro?.total}
                  </span>{' '}
                  sondas ok · agent p50 {scoreboard.cerebro?.agent_p50_ms}ms · p95{' '}
                  {scoreboard.cerebro?.agent_p95_ms}ms · max {scoreboard.cerebro?.agent_max_ms}ms
                </p>
              )}
            </div>
          </div>
        )}

        {/* Web + datos */}
        {scoreboard?.web && (
          <div className={`${card} mb-6`}>
            <h2 className="mb-2 text-lg font-semibold">Web y datos</h2>
            <p className="text-sm text-slate-300">
              Express :3102 — p50 {scoreboard.web.express?.p50_ms}ms · p95{' '}
              {scoreboard.web.express?.p95_ms}ms · fallos {scoreboard.web.express?.fail}
            </p>
            <p className="text-sm text-slate-300">
              Landing —{' '}
              {scoreboard.web.landing?.ok
                ? `HTTP ${scoreboard.web.landing.status} en ${scoreboard.web.landing.ms}ms`
                : `❌ ${scoreboard.web.landing?.error ?? ''}`}
            </p>
            {scoreboard.datos && (
              <p className="mt-1 text-sm text-slate-300">
                {Object.entries(scoreboard.datos)
                  .map(([k, v]) => `${k}: p50 ${v.p50_ms}ms · p95 ${v.p95_ms}ms`)
                  .join(' · ')}
              </p>
            )}
          </div>
        )}

        {/* Runs */}
        <div className={`${card} mb-6`}>
          <h2 className="mb-3 text-lg font-semibold">Runs — budget vs real</h2>
          {runs.length === 0 ? (
            <p className="text-sm text-slate-500">
              Sin ejecuciones registradas todavía (POST /api/v1/arita/goal).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className={th}>Timestamp</th>
                    <th className={th}>task_type</th>
                    <th className={th}>agente</th>
                    <th className={th}>wall ms</th>
                    <th className={th}>budget ms</th>
                    <th className={th}>estado</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r, i) => (
                    <tr key={i} className="border-b border-slate-800/50">
                      <td className={td}>{new Date(r.ts).toLocaleTimeString('es-UY')}</td>
                      <td className={td}>{r.task_type}</td>
                      <td className={td}>{r.agent_name ?? '—'}</td>
                      <td className={td}>{r.wall_ms ?? '—'}</td>
                      <td className={td}>{r.budget_ms ?? '—'}</td>
                      <td className={td}>
                        {r.status === 'ok' ? (
                          <span className="text-emerald-400">✅</span>
                        ) : r.status === 'degraded' ? (
                          <span className="text-amber-400">⚠️ degraded</span>
                        ) : (
                          <span className="text-red-400">❌</span>
                        )}
                        {r.over_budget ? ' (over budget)' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Entropy commitments */}
        <div className={card}>
          <h2 className="mb-3 text-lg font-semibold">Entropy beacon — azar certificado</h2>
          <p className="mb-3 text-xs text-slate-500">
            Decisiones estocásticas atadas a pulsos NIST con commit-reveal (spec principio 5).{' '}
            <code>
              POST /api/v1/arita/entropy/commit {'{'}context, secret{'}'}
            </code>{' '}
            → <code>POST /api/v1/arita/entropy/reveal</code>
          </p>
          {commitments.length === 0 ? (
            <p className="text-sm text-slate-500">Sin commitments todavía.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className={th}>Contexto</th>
                    <th className={th}>Commitment</th>
                    <th className={th}>Beacon pulse</th>
                    <th className={th}>Fecha</th>
                    <th className={th}>Revealed</th>
                  </tr>
                </thead>
                <tbody>
                  {commitments.map((c) => (
                    <tr key={c.id} className="border-b border-slate-800/50">
                      <td className={td}>{c.context}</td>
                      <td className={`${td} font-mono text-xs`}>{c.commitment.slice(0, 16)}…</td>
                      <td className={`${td} font-mono text-xs`}>{c.beacon_pulse_id ?? '—'}</td>
                      <td className={td}>{new Date(c.ts).toLocaleString('es-UY')}</td>
                      <td className={td}>{c.revealed ? '✅' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
