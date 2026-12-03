/**
 * SystemPulsePanel — "Pulso del Sistema": una sola pantalla con la salud
 * unificada del stack ByeBut.
 *
 * Fuentes (todas vía proxies Express → sidecars Rust):
 * - GET /api/v1/subagents/verdict      → green|yellow|red + razones
 * - GET /api/v1/subagents/power/status → tabla energética (Power Governor)
 * - GET /api/v1/autonomous-rust/capacity → métricas por agente del event bus
 *
 * Distingue "dormido" (asleep) de "caído" (down): un servicio dormido por
 * el Power Governor no es una falla.
 */

'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Moon,
  Power,
  RefreshCw,
  Server,
  AlertTriangle,
  ShieldAlert,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos ────────────────────────────────────────────────────────────

interface Verdict {
  verdict: 'green' | 'yellow' | 'red';
  reasons: string[];
  asleep: string[];
  waking: string[];
  pending_approvals: number;
  smoke: { passed: number; failed: number; total: number } | null;
  maintenance: { passed: number; failed: number; total: number } | null;
  power_mode: string;
  timestamp: string;
}

interface PowerService {
  service: string;
  pm2_app: string;
  port: number;
  state: 'active' | 'standby' | 'asleep' | 'waking';
  dormible: boolean;
  idle_secs: number | null;
  idle_for_secs: number;
  state_for_secs: number;
  wake_count: number;
  sleep_count: number;
  healthy?: boolean;
  note?: string;
}

interface PowerStatus {
  mode: string;
  eval_secs: number;
  services: PowerService[];
  totals: {
    wake_count: number;
    sleep_count: number;
    idle_seconds_saved: number;
  };
  timestamp: string;
}

interface AgentStat {
  agent: string;
  executions: number;
  successes: number;
  failures: number;
  // null cuando no hay ejecuciones decididas (event_hub.rs) — no es 0%.
  success_rate: number | null;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  avg_ms: number;
  wall_p95_ms?: number;
  capacity_pct?: number;
  undecided?: number;
  prediction?: {
    mae?: number;
    samples?: number;
    avg_predicted?: number;
    avg_actual?: number;
  };
}

// Shape real de GET /api/v1/autonomous-rust/capacity (event_hub.rs):
// { agents, agents_with_data, total_events, timestamp, scope }.
interface Capacity {
  agents: AgentStat[];
  agents_with_data: number;
  total_events: number;
}

interface RepairApproval {
  id: string;
  agent: string;
  action: string;
  params: Record<string, unknown>;
  risk: 'read_only' | 'safe_write' | 'process_control' | 'destructive';
  status: string;
  requested_at: string;
  decided_by?: string | null;
}

const RISK_BADGE: Record<RepairApproval['risk'], string> = {
  read_only: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  safe_write: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  process_control: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  destructive: 'bg-red-500/15 text-red-300 border-red-500/30',
};

// ─── Helpers ──────────────────────────────────────────────────────────

function humanizeSecs(secs: number): string {
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`;
  return `${Math.floor(secs / 86400)}d ${Math.floor((secs % 86400) / 3600)}h`;
}

function verdictStyle(v: string | undefined) {
  switch (v) {
    case 'green':
      return {
        ring: 'border-emerald-500/50',
        bg: 'bg-emerald-500/10',
        text: 'text-emerald-400',
        label: 'SISTEMA SANO',
      };
    case 'yellow':
      return {
        ring: 'border-amber-500/50',
        bg: 'bg-amber-500/10',
        text: 'text-amber-400',
        label: 'ATENCIÓN',
      };
    case 'red':
      return {
        ring: 'border-red-500/50',
        bg: 'bg-red-500/10',
        text: 'text-red-400',
        label: 'CRÍTICO',
      };
    default:
      return {
        ring: 'border-slate-600',
        bg: 'bg-slate-800/50',
        text: 'text-slate-400',
        label: 'DESCONOCIDO',
      };
  }
}

function stateStyle(state: string) {
  switch (state) {
    case 'active':
      return { dot: 'bg-emerald-400', text: 'text-emerald-300', label: 'activo' };
    case 'standby':
      return { dot: 'bg-slate-400', text: 'text-slate-300', label: 'standby' };
    case 'asleep':
      return { dot: 'bg-sky-400', text: 'text-sky-300', label: 'dormido' };
    case 'waking':
      return { dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300', label: 'despertando' };
    default:
      return { dot: 'bg-slate-500', text: 'text-slate-400', label: state };
  }
}

// ─── Componente ───────────────────────────────────────────────────────

export default function SystemPulsePanel({ readOnly = false }: { readOnly?: boolean }) {
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [power, setPower] = useState<PowerStatus | null>(null);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [approvals, setApprovals] = useState<RepairApproval[]>([]);
  const [busyApproval, setBusyApproval] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastFetchAt, setLastFetchAt] = useState<Date | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [vRes, pRes, cRes, aRes] = await Promise.allSettled([
        authenticatedFetch('/api/v1/subagents/verdict'),
        authenticatedFetch('/api/v1/subagents/power/status?probe=1'),
        authenticatedFetch('/api/v1/autonomous-rust/capacity'),
        // readOnly (no-admin) no renderiza approvals — no gastar el fetch.
        readOnly
          ? Promise.resolve(null)
          : authenticatedFetch('/api/v1/autonomous-rust/repair-approvals?status=pending'),
      ]);
      if (vRes.status === 'fulfilled' && vRes.value.ok) {
        setVerdict(await vRes.value.json());
      }
      if (pRes.status === 'fulfilled' && pRes.value.ok) {
        setPower(await pRes.value.json());
      }
      if (cRes.status === 'fulfilled' && cRes.value.ok) {
        setCapacity(await cRes.value.json());
      }
      const aVal = aRes.status === 'fulfilled' ? aRes.value : null;
      if (aVal?.ok) {
        const data = await aVal.json();
        setApprovals(Array.isArray(data?.approvals) ? data.approvals : []);
      }
      const anyOk = [vRes, pRes, cRes].some((r) => r.status === 'fulfilled' && r.value.ok);
      if (anyOk) setLastFetchAt(new Date());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [readOnly]);

  useEffect(() => {
    load();
    if (!autoRefresh) return;
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load, autoRefresh]);

  const decideApproval = async (id: string, decision: 'approve' | 'deny') => {
    setBusyApproval(id);
    setActionMsg(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/autonomous-rust/repair-approvals/${encodeURIComponent(id)}/decision`,
        { method: 'POST', body: JSON.stringify({ decision, decided_by: 'system-pulse' }) }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setActionMsg(
          decision === 'approve'
            ? `✓ ${id}: aprobada${data?.executed === false ? ' (pendiente de ejecución)' : ' y ejecutada'}`
            : `✓ ${id}: rechazada`
        );
      } else {
        setActionMsg(`✗ ${id}: ${data?.error ?? data?.message ?? `HTTP ${res.status}`}`);
      }
      load();
    } catch {
      setActionMsg(`✗ ${id}: error de red`);
    } finally {
      setBusyApproval(null);
    }
  };

  const powerAction = async (action: 'ensure' | 'sleep', service: string) => {
    setActionMsg(null);
    try {
      const res = await authenticatedFetch(`/api/v1/subagents/power/${action}`, {
        method: 'POST',
        body: JSON.stringify({ service, reason: 'panel manual' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 202) {
        setActionMsg(
          `⏳ ${service}: requiere aprobación humana (approval_id: ${data.approval_id ?? '?'})`
        );
      } else if (data.ok || data.state) {
        setActionMsg(`✓ ${service}: ${data.state ?? (data.ok ? 'ok' : 'done')}`);
      } else {
        setActionMsg(`✗ ${service}: ${data.error ?? data.reason ?? `HTTP ${res.status}`}`);
      }
      load();
    } catch {
      setActionMsg(`✗ ${service}: error de red`);
    }
  };

  if (loading && !verdict && !power) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  const vs = verdictStyle(verdict?.verdict);
  const agents = [...(capacity?.agents ?? [])].sort((a, b) => b.executions - a.executions);

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Activity className="w-7 h-7 text-emerald-400" />
            Pulso del Sistema
          </h1>
          <p className="text-slate-400 mt-1">
            Salud unificada del stack: veredicto, energía y rendimiento de agentes
            {lastFetchAt && (
              <span className="text-slate-500">
                {' '}
                · actualizado {lastFetchAt.toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-4 py-2 rounded-lg text-sm flex items-center gap-2 ${
              autoRefresh
                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            <Zap className="w-4 h-4" />
            Auto {autoRefresh ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={load}
            disabled={refreshing}
            className="px-4 py-2 bg-slate-800 text-slate-200 rounded-lg text-sm flex items-center gap-2 hover:bg-slate-700 disabled:opacity-50 border border-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-4 py-3 text-sm text-slate-200">
          {actionMsg}
        </div>
      )}

      {/* Veredicto */}
      <div className={`rounded-2xl border ${vs.ring} ${vs.bg} p-6`}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            {verdict?.verdict === 'green' ? (
              <CheckCircle2 className={`w-10 h-10 ${vs.text}`} />
            ) : verdict?.verdict === 'red' ? (
              <XCircle className={`w-10 h-10 ${vs.text}`} />
            ) : (
              <AlertTriangle className={`w-10 h-10 ${vs.text}`} />
            )}
            <div>
              <div className={`text-2xl font-bold ${vs.text}`}>{vs.label}</div>
              <div className="text-slate-400 text-sm">
                {verdict
                  ? `modo power: ${verdict.power_mode} · ${new Date(verdict.timestamp).toLocaleString()}`
                  : 'sin datos del verificador'}
              </div>
            </div>
          </div>
          <div className="flex gap-3 text-sm">
            {verdict?.pending_approvals ? (
              <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                {verdict.pending_approvals} aprobaciones pendientes
              </span>
            ) : null}
            {verdict?.asleep?.map((s) => (
              <span
                key={s}
                className="px-3 py-1 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30 flex items-center gap-1"
              >
                <Moon className="w-3 h-3" /> {s} dormido
              </span>
            ))}
            {verdict?.waking?.map((s) => (
              <span
                key={s}
                className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30"
              >
                {s} despertando
              </span>
            ))}
          </div>
        </div>

        {verdict?.reasons?.length ? (
          <ul className="mt-4 space-y-1 text-sm text-slate-300">
            {verdict.reasons.map((r, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-slate-500">•</span> {r}
              </li>
            ))}
          </ul>
        ) : null}

        {(verdict?.smoke || verdict?.maintenance) && (
          <div className="mt-4 flex gap-4 text-xs text-slate-400">
            {verdict.smoke && (
              <span>
                Smoke: {verdict.smoke.passed}/{verdict.smoke.total} OK
                {verdict.smoke.failed > 0 && (
                  <span className="text-red-400"> · {verdict.smoke.failed} fallaron</span>
                )}
              </span>
            )}
            {verdict.maintenance && (
              <span>
                Maintenance: {verdict.maintenance.passed}/{verdict.maintenance.total} OK
                {verdict.maintenance.failed > 0 && (
                  <span className="text-red-400"> · {verdict.maintenance.failed} fallaron</span>
                )}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Aprobaciones pendientes — decisiones del operador (solo admin) */}
      {!readOnly && approvals.length > 0 && (
        <div className="bg-slate-900/60 border border-amber-500/30 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-semibold text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" />
              Aprobaciones pendientes ({approvals.length})
            </h2>
            <a
              href="/admin/internal/repairs"
              className="text-xs text-sky-400 hover:text-sky-300 underline"
            >
              Ver cola completa →
            </a>
          </div>
          <div className="space-y-3">
            {approvals.map((a) => {
              const busy = busyApproval === a.id;
              const paramsStr = JSON.stringify(a.params ?? {});
              return (
                <div
                  key={a.id}
                  className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <Bot className="w-4 h-4 text-sky-400" />
                    <span className="text-sm font-medium text-slate-200">{a.agent}</span>
                    <code className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] text-sky-300">
                      {a.action}
                    </code>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${RISK_BADGE[a.risk] ?? RISK_BADGE.destructive}`}
                    >
                      {a.risk}
                    </span>
                    <span className="ml-auto text-[10px] text-slate-500">
                      {new Date(a.requested_at).toLocaleString()}
                    </span>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200 truncate font-mono">
                      {paramsStr.length > 160 ? paramsStr.slice(0, 160) + '…' : paramsStr}
                    </summary>
                    <pre className="mt-2 max-h-48 overflow-auto rounded bg-slate-950 p-2 text-[10px] text-slate-400">
                      {JSON.stringify(a.params, null, 2)}
                      {'\n\napproval: '}
                      {a.id}
                    </pre>
                  </details>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      disabled={busy}
                      onClick={() => decideApproval(a.id, 'approve')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {busy ? 'Ejecutando…' : 'Aprobar y ejecutar'}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => decideApproval(a.id, 'deny')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-slate-300 text-xs hover:bg-slate-800 disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Rechazar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Energía / Power Governor */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <Power className="w-5 h-5 text-sky-400" />
            Energía del stack
          </h2>
          {power && (
            <div className="text-xs text-slate-400 flex gap-4">
              <span>
                modo <span className="text-slate-200 font-medium">{power.mode}</span>
              </span>
              <span>wakes {power.totals.wake_count}</span>
              <span>sleeps {power.totals.sleep_count}</span>
              <span>
                idle ahorrado ≈{' '}
                <span className="text-emerald-300 font-medium">
                  {humanizeSecs(power.totals.idle_seconds_saved)}
                </span>
              </span>
            </div>
          )}
        </div>

        {!power ? (
          <p className="text-slate-500 text-sm">Power Governor no responde (sidecar :8084).</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {power.services.map((s) => {
              const st = stateStyle(s.state);
              return (
                <div
                  key={s.service}
                  className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-slate-200 truncate">{s.service}</span>
                    <span className={`flex items-center gap-1.5 text-xs ${st.text}`}>
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 space-y-1">
                    <div>
                      :{s.port} · pm2 <span className="text-slate-400">{s.pm2_app}</span>
                      {s.dormible && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-400">
                          dormible {humanizeSecs(s.idle_secs ?? 0)}
                        </span>
                      )}
                    </div>
                    <div>
                      idle hace {humanizeSecs(s.idle_for_secs)}
                      {s.healthy !== undefined && (
                        <span className={s.healthy ? 'text-emerald-400' : 'text-red-400'}>
                          {' '}
                          · health {s.healthy ? 'ok' : 'falló'}
                        </span>
                      )}
                    </div>
                    {(s.wake_count > 0 || s.sleep_count > 0) && (
                      <div>
                        wakes {s.wake_count} · sleeps {s.sleep_count}
                      </div>
                    )}
                    {s.note && <div className="text-amber-400/80">{s.note}</div>}
                  </div>
                  {!readOnly && (
                    <div className="mt-3 flex gap-2">
                      {(s.state === 'asleep' || s.state === 'waking') && (
                        <button
                          onClick={() => powerAction('ensure', s.service)}
                          className="text-xs px-2.5 py-1 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30 hover:bg-sky-500/20"
                        >
                          Despertar
                        </button>
                      )}
                      {s.dormible && s.state === 'active' && power.mode === 'on' && (
                        <button
                          onClick={() => powerAction('sleep', s.service)}
                          className="text-xs px-2.5 py-1 rounded bg-slate-700/60 text-slate-300 border border-slate-600 hover:bg-slate-700"
                        >
                          Dormir
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Agentes */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-violet-400" />
            Rendimiento del swarm
          </h2>
          {capacity && (
            <div className="text-xs text-slate-400 flex gap-4">
              <span>
                <span className="text-slate-200 font-medium">{capacity.agents.length}</span> agentes
              </span>
              <span>
                <span className="text-slate-200 font-medium">{capacity.agents_with_data}</span> con
                datos
              </span>
              <span>
                <span className="text-slate-200 font-medium">{capacity.total_events}</span> eventos
              </span>
            </div>
          )}
        </div>

        {!capacity || agents.length === 0 ? (
          <p className="text-slate-500 text-sm">
            Sin métricas de agentes todavía (el event bus las acumula con cada ejecución).
          </p>
        ) : (
          <div className="max-h-[560px] overflow-auto rounded-lg border border-slate-800">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-900 z-10">
                <tr className="text-left text-slate-500 border-b border-slate-800">
                  <th className="pb-2 pr-4 pl-4 font-medium">Agente</th>
                  <th className="pb-2 pr-4 font-medium text-right">Ejecuciones</th>
                  <th className="pb-2 pr-4 font-medium text-right">Éxito</th>
                  <th className="pb-2 pr-4 font-medium text-right">p50</th>
                  <th className="pb-2 pr-4 font-medium text-right">p95</th>
                  <th className="pb-2 pr-4 font-medium text-right">p99</th>
                  <th className="pb-2 pr-4 font-medium text-right">Promedio</th>
                  <th
                    className="pb-2 pr-4 font-medium text-right"
                    title="Error absoluto medio entre el score predicho por el orquestador y el impacto real (0 = perfecto, 1 = peor caso)"
                  >
                    MAE predicción
                  </th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr
                    key={a.agent}
                    className="border-b border-slate-800/50 hover:bg-slate-800/30"
                    title={
                      a.undecided
                        ? `${a.undecided} ejecuciones sin decidir · capacity ${a.capacity_pct ?? '?'}%`
                        : undefined
                    }
                  >
                    <td className="py-2.5 pr-4 pl-4 text-slate-200 font-medium">{a.agent}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-300">{a.executions}</td>
                    <td className="py-2.5 pr-4 text-right">
                      {a.success_rate === null || a.success_rate === undefined ? (
                        <span className="text-slate-500" title="sin ejecuciones decididas">
                          —
                        </span>
                      ) : (
                        <span
                          className={
                            a.success_rate >= 0.8
                              ? 'text-emerald-400'
                              : a.success_rate >= 0.5
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }
                        >
                          {(a.success_rate * 100).toFixed(0)}%
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-400">
                      {a.p50_ms ? `${(a.p50_ms / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-400">
                      {a.p95_ms ? `${(a.p95_ms / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-400">
                      {a.p99_ms ? `${(a.p99_ms / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-400">
                      {a.avg_ms ? `${(a.avg_ms / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right ${
                        a.prediction?.mae === undefined
                          ? 'text-slate-500'
                          : a.prediction.mae <= 0.1
                            ? 'text-emerald-400'
                            : a.prediction.mae <= 0.3
                              ? 'text-amber-400'
                              : 'text-red-400'
                      }`}
                      title={
                        a.prediction?.samples
                          ? `${a.prediction.samples} muestras · predicho prom. ${a.prediction.avg_predicted?.toFixed(2) ?? '?'} · real prom. ${a.prediction.avg_actual?.toFixed(2) ?? '?'}`
                          : undefined
                      }
                    >
                      {a.prediction?.mae !== undefined ? a.prediction.mae.toFixed(3) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer honesto */}
      <div className="text-xs text-slate-500 flex items-center gap-2 pb-4">
        <Server className="w-3.5 h-3.5" />
        Datos: sidecar :8084 (verdict + power) y event bus (capacity). El modo{' '}
        <span className="text-slate-300">{power?.mode ?? 'monitor'}</span> del Power Governor define
        si "dormir" actúa de verdad o solo observa.
      </div>
    </div>
  );
}
