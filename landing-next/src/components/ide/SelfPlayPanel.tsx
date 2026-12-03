'use client';

/**
 * SelfPlayPanel — dashboards de los dos motores self-play ("AlphaGo-style").
 *
 *   - v2 (rust-prediction-sidecar :8087): probes medidos reales +
 *     pipeline de predicción (ensemble/unified). GET /api/v1/predictions/selfplay/status
 *   - v1 (rust-sidecar :8080): TimingPredictor + LearningEngine.
 *     GET /api/v1/predictions/selfplay/v1 (proxy Express → :8080)
 *
 * Polling cada 10s vía authenticatedFetch (las rutas exigen requireAuth
 * + x-sidecar-key server-side). Botón "Run" dispara un ciclo manual v2.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

// ─── Types (espejo de los JSON de los sidecars) ─────────────────────────────

interface SelfWorkSignals {
  kind: 'agent' | 'game' | 'model';
  name: string;
  exec_ms?: number;
  inner_wall_ms?: number;
  reported_success?: boolean;
  bet?: number;
  win?: number;
  requested?: string;
  tokens?: number;
}

interface SelfPlayProbeResult {
  probe: string;
  ok: boolean;
  actual_ms: number;
  detail?: string;
  predicted_ms?: number;
  ensemble_members?: number;
  fused?: boolean;
  recorded?: boolean;
  reason?: string;
  signals?: SelfWorkSignals;
}

interface WorkforceRow {
  kind: string;
  name: string;
  runs: number;
  fails: number;
  avg_ms: number;
  wins: number;
  tokens: number;
}

interface SelfPlayCycle {
  status: string;
  engine: string;
  probes_ran: number;
  records_written: number;
  skipped_no_prediction: number;
  results: SelfPlayProbeResult[];
  timestamp: string;
}

interface SelfPlayV2Status {
  engine: string;
  enabled: boolean;
  interval_secs: number;
  probes_configured: string[];
  timing_samples: number;
  workforce?: WorkforceRow[];
  last_cycle: SelfPlayCycle | null;
}

interface SelfPlayV1Stats {
  total_sessions: number;
  total_tasks_generated: number;
  average_prediction_error_ms: number;
  average_accuracy_percent: number;
  last_session_at: number;
  is_running: boolean;
}

interface SelfPlayV1Response {
  stats?: { stats?: SelfPlayV1Stats; status?: string };
  config?: {
    training_interval_ms: number;
    tasks_per_session: number;
    enabled: boolean;
    timing_variance_percent: number;
  };
}

// ─── Small UI atoms ─────────────────────────────────────────────────────────

function Chip({ label, value, tone = 'slate' }: { label: string; value: string; tone?: 'slate' | 'green' | 'amber' | 'red' }) {
  const tones: Record<string, string> = {
    slate: 'border-slate-700/60 text-slate-300',
    green: 'border-emerald-500/40 text-emerald-300',
    amber: 'border-amber-500/40 text-amber-300',
    red: 'border-red-500/40 text-red-300',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-mono ${tones[tone]}`}>
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">{children}</h3>
  );
}

// ─── Panel ──────────────────────────────────────────────────────────────────

export function SelfPlayPanel() {
  const [v2, setV2] = useState<SelfPlayV2Status | null>(null);
  const [v1, setV1] = useState<SelfPlayV1Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const [r2, r1] = await Promise.all([
        authenticatedFetch('/api/v1/predictions/selfplay/status'),
        authenticatedFetch('/api/v1/predictions/selfplay/v1'),
      ]);
      if (r2.ok) setV2(await r2.json());
      if (r1.ok) setV1(await r1.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    load();
    timerRef.current = setInterval(() => {
      if (!document.hidden) load();
    }, 10000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [load]);

  const triggerCycle = useCallback(async () => {
    setRunning(true);
    try {
      await authenticatedFetch('/api/v1/predictions/selfplay/run', { method: 'POST' });
      setLastRunAt(new Date().toLocaleTimeString());
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }, [load]);

  const v1Stats = v1?.stats?.stats;
  const v1Config = v1?.config;
  const cycle = v2?.last_cycle ?? null;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 font-mono text-[11px] text-slate-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <SectionTitle>Self-Play Engines</SectionTitle>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Loops predict → measure → learn corriendo en background
          </p>
        </div>
        <button
          onClick={triggerCycle}
          disabled={running}
          className="rounded-md border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[10px] font-semibold text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-50"
        >
          {running ? 'Corriendo…' : 'Run ciclo v2'}
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-[10px] text-red-300">
          {error}
        </div>
      )}

      {/* ── v2: prediction sidecar ─────────────────────────────────────── */}
      <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-violet-300">
            v2 · Prediction Sidecar :8087
          </span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${v2?.enabled ? 'bg-emerald-400' : 'bg-slate-600'}`}
            title={v2?.enabled ? 'enabled' : 'disabled'}
          />
        </div>

        {v2 ? (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <Chip label="interval" value={`${v2.interval_secs}s`} />
              <Chip label="samples" value={String(v2.timing_samples)} />
              <Chip label="probes" value={String(v2.probes_configured.length)} />
              {cycle && (
                <Chip
                  label="último ciclo"
                  value={new Date(cycle.timestamp).toLocaleTimeString()}
                  tone="slate"
                />
              )}
            </div>

            {cycle && (
              <div className="mb-2 grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded bg-slate-800/60 px-1 py-1">
                  <div className="text-slate-500">probes</div>
                  <div className="font-semibold text-slate-200">{cycle.probes_ran}</div>
                </div>
                <div className="rounded bg-slate-800/60 px-1 py-1">
                  <div className="text-slate-500">records</div>
                  <div className="font-semibold text-emerald-300">{cycle.records_written}</div>
                </div>
                <div className="rounded bg-slate-800/60 px-1 py-1">
                  <div className="text-slate-500">cold-start</div>
                  <div className="font-semibold text-amber-300">{cycle.skipped_no_prediction}</div>
                </div>
                <div className="rounded bg-slate-800/60 px-1 py-1">
                  <div className="text-slate-500">ok rate</div>
                  <div className="font-semibold text-slate-200">
                    {cycle.results.length
                      ? `${Math.round((cycle.results.filter((r) => r.ok).length / cycle.results.length) * 100)}%`
                      : '—'}
                  </div>
                </div>
              </div>
            )}

            {cycle?.results && cycle.results.length > 0 && (
              <div className="max-h-64 overflow-y-auto rounded border border-slate-800">
                <table className="w-full text-left text-[10px]">
                  <thead className="sticky top-0 bg-slate-900 text-slate-500">
                    <tr>
                      <th className="px-2 py-1 font-medium">probe</th>
                      <th className="px-2 py-1 font-medium">pred</th>
                      <th className="px-2 py-1 font-medium">actual</th>
                      <th className="px-2 py-1 font-medium">estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cycle.results.map((r) => (
                      <tr key={r.probe} className="border-t border-slate-800/60">
                        <td className="px-2 py-1 text-slate-300">{r.probe}</td>
                        <td className="px-2 py-1 text-slate-400">
                          {r.predicted_ms != null ? `${r.predicted_ms}ms` : '—'}
                        </td>
                        <td className="px-2 py-1 text-slate-400">{r.actual_ms}ms</td>
                        <td className="px-2 py-1">
                          {r.ok ? (
                            <span className="text-emerald-400">ok</span>
                          ) : (
                            <span className="text-red-400" title={r.detail}>
                              fail
                            </span>
                          )}
                          {r.recorded === false && (
                            <span className="ml-1 text-amber-400/70" title={r.reason}>
                              (sin pred)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Workforce leaderboard — señales del trabajo real
                ejecutado (agentes, juegos, modelos LLM). */}
            {v2.workforce && v2.workforce.length > 0 && (
              <div className="mt-2">
                <SectionTitle>Workforce · trabajo real ejecutado</SectionTitle>
                <div className="mt-1 max-h-48 overflow-y-auto rounded border border-slate-800">
                  <table className="w-full text-left text-[10px]">
                    <thead className="sticky top-0 bg-slate-900 text-slate-500">
                      <tr>
                        <th className="px-2 py-1 font-medium">tipo</th>
                        <th className="px-2 py-1 font-medium">nombre</th>
                        <th className="px-2 py-1 font-medium text-right">runs</th>
                        <th className="px-2 py-1 font-medium text-right">avg ms</th>
                        <th className="px-2 py-1 font-medium text-right">extra</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(['agent', 'model', 'game'] as const).flatMap((kind) =>
                        v2.workforce!
                          .filter((w) => w.kind === kind)
                          .map((w) => (
                            <tr key={`${w.kind}/${w.name}`} className="border-t border-slate-800/60">
                              <td className="px-2 py-1 text-slate-500">{w.kind}</td>
                              <td className="px-2 py-1 text-slate-300">{w.name}</td>
                              <td className="px-2 py-1 text-right text-slate-400">
                                {w.runs}
                                {w.fails > 0 && <span className="text-red-400"> ({w.fails}✗)</span>}
                              </td>
                              <td className="px-2 py-1 text-right text-slate-400">
                                {Math.round(w.avg_ms)}
                              </td>
                              <td className="px-2 py-1 text-right text-slate-500">
                                {w.kind === 'game' && w.wins > 0 ? `${w.wins}W` : ''}
                                {w.kind === 'model' && w.tokens > 0 ? `${w.tokens}tok` : ''}
                              </td>
                            </tr>
                          )),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-slate-500">Cargando…</p>
        )}
      </div>

      {/* ── v1: monolito :8080 ──────────────────────────────────────────── */}
      <div className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-sky-300">
            v1 · Monolito :8080
          </span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${v1Stats?.is_running ? 'bg-emerald-400' : 'bg-slate-600'}`}
            title={v1Stats?.is_running ? 'running' : 'stopped'}
          />
        </div>

        {v1Stats ? (
          <div className="flex flex-wrap gap-1.5">
            <Chip
              label="running"
              value={v1Stats.is_running ? 'sí' : 'no'}
              tone={v1Stats.is_running ? 'green' : 'red'}
            />
            <Chip label="sesiones" value={String(v1Stats.total_sessions)} />
            <Chip label="tareas" value={String(v1Stats.total_tasks_generated)} />
            <Chip
              label="accuracy"
              value={`${v1Stats.average_accuracy_percent.toFixed(1)}%`}
              tone="green"
            />
            <Chip
              label="error prom."
              value={`${Math.round(v1Stats.average_prediction_error_ms)}ms`}
            />
            {v1Config && (
              <>
                <Chip label="interval" value={`${Math.round(v1Config.training_interval_ms / 1000)}s`} />
                <Chip label="tasks/sesión" value={String(v1Config.tasks_per_session)} />
                <Chip
                  label="enabled"
                  value={v1Config.enabled ? 'sí' : 'no'}
                  tone={v1Config.enabled ? 'green' : 'amber'}
                />
              </>
            )}
          </div>
        ) : (
          <p className="text-slate-500">Cargando…</p>
        )}
      </div>

      {lastRunAt && (
        <p className="text-[9px] text-slate-600">Último run manual: {lastRunAt}</p>
      )}
    </div>
  );
}

export default SelfPlayPanel;
