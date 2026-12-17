'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { authenticatedFetch } from '@/lib/api';
import {
  Activity,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Dna,
  Eye,
  FlaskConical,
  GitBranch,
  Landmark,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Timer,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';

// ─── Tipos ──────────────────────────────────────────────────────────────────

interface FlowEvent {
  ts: string;
  stage: string;
  kind: string;
  summary: string;
  agent?: string;
  task_type?: string;
  success?: boolean | null;
  meta?: Record<string, unknown>;
}

interface StageStats {
  stage: string;
  events: number;
  coverage_from?: string;
  succeeded?: number;
  failed?: number;
  success_rate?: number | null;
  wall_ms_p50?: number | null;
  converged?: number;
  convergence_rate?: number | null;
  verdicts?: Record<string, number>;
  pending_approvals?: number;
  decided_in_window?: number;
  slo_violations?: number;
  top_failing?: Array<{ task_type: string; ok: number; fail: number; success_rate: number | null }>;
}

interface OracleStatus {
  enabled?: boolean;
  interval_secs?: number;
  last_cycle?: { created?: number; dropped?: number };
}

interface DuoStats {
  total?: number;
  converged?: number;
  not_converged?: number;
  convergence_rate?: number | null;
  by_verdict?: Record<string, number>;
  by_pair?: Record<string, { runs: number; converged: number; not_converged: number }>;
}

interface VerdictInfo {
  status?: string;
  verdict?: string;
  pending_approvals?: number;
  reasons?: string[];
}

interface CalibrationInfo {
  has_data?: boolean;
  samples?: number;
  brier_score?: number;
  domains_tracked?: number;
  drift?: { is_drifting?: boolean };
  isotonic?: { available?: boolean; fit_brier?: number; samples?: number };
}

interface CapacityAgent {
  agent: string;
  capacity_pct?: number;
  capacity_pct_attributable?: number;
  success_rate?: number;
  total_tasks?: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const STAGE_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  oracle: {
    label: 'Oráculo',
    color: 'text-amber-300',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
  },
  predictor: {
    label: 'Predictor',
    color: 'text-violet-300',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/30',
  },
  duo: { label: 'Duo', color: 'text-sky-300', bg: 'bg-sky-500/10', border: 'border-sky-500/30' },
  execution: {
    label: 'Ejecución',
    color: 'text-emerald-300',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
  },
  feedback: {
    label: 'Feedback',
    color: 'text-fuchsia-300',
    bg: 'bg-fuchsia-500/10',
    border: 'border-fuchsia-500/30',
  },
  evolution: {
    label: 'Evolución',
    color: 'text-rose-300',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/30',
  },
  governance: {
    label: 'Gobernanza',
    color: 'text-orange-300',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
  },
  infra: {
    label: 'Infra',
    color: 'text-cyan-300',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/30',
  },
};

function pct(v: number | null | undefined): string {
  return v == null ? '—' : `${(v * 100).toFixed(0)}%`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-UY', { hour12: false });
}

function fmtAgo(iso?: string): string {
  if (!iso) return '—';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return `${Math.floor(s)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await authenticatedFetch(path, { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ─── Componentes ────────────────────────────────────────────────────────────

function StageCard({
  stage,
  icon,
  href,
  status,
  metrics,
}: {
  stage: keyof typeof STAGE_META;
  icon: React.ReactNode;
  href: string;
  status: 'ok' | 'warn' | 'down' | 'unknown';
  metrics: Array<{ label: string; value: string }>;
}) {
  const meta = STAGE_META[stage];
  const dot =
    status === 'ok'
      ? 'bg-emerald-400'
      : status === 'warn'
        ? 'bg-amber-400'
        : status === 'down'
          ? 'bg-red-400'
          : 'bg-slate-500';
  return (
    <a
      href={href}
      className={`group relative flex flex-col gap-2 rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-lg ${meta.bg} ${meta.border}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={meta.color}>{icon}</span>
          <span className={`text-sm font-semibold ${meta.color}`}>{meta.label}</span>
        </div>
        <span
          className={`h-2.5 w-2.5 rounded-full ${dot} ${status === 'ok' ? 'animate-pulse' : ''}`}
        />
      </div>
      <div className="space-y-1">
        {metrics.map((m) => (
          <div key={m.label} className="flex items-baseline justify-between text-xs">
            <span className="text-slate-400">{m.label}</span>
            <span className="font-mono font-semibold text-slate-100">{m.value}</span>
          </div>
        ))}
      </div>
      <ChevronRight className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  );
}

function FlowArrow() {
  return (
    <div className="hidden lg:flex items-center justify-center text-slate-600">
      <ArrowRight className="h-5 w-5" />
    </div>
  );
}

// ─── Página ─────────────────────────────────────────────────────────────────

export default function OracleFlowPage() {
  const { isAuthenticated } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [oracle, setOracle] = useState<OracleStatus | null>(null);
  const [calibration, setCalibration] = useState<CalibrationInfo | null>(null);
  const [ensembleWeights, setEnsembleWeights] = useState<{
    domains?: number;
    total_weights?: number;
  } | null>(null);
  const [duoStats, setDuoStats] = useState<DuoStats | null>(null);
  const [verdict, setVerdict] = useState<VerdictInfo | null>(null);
  const [capacity, setCapacity] = useState<{ agents?: CapacityAgent[] } | null>(null);
  const [evolution, setEvolution] = useState<{
    total?: number;
    by_status?: Record<string, number>;
  } | null>(null);
  const [stageStats, setStageStats] = useState<StageStats[] | null>(null);
  const [events, setEvents] = useState<FlowEvent[]>([]);
  const [sources, setSources] = useState<Record<string, number>>({});
  const [hours, setHours] = useState(24);
  const [stageFilter, setStageFilter] = useState<string>('all');

  const load = useCallback(async () => {
    const [o, c, ew, ds, v, cap, ev, ss, tl] = await Promise.all([
      getJson<OracleStatus>('/api/v1/predictions/oracles/status'),
      getJson<CalibrationInfo>('/api/v1/predictions/calibration'),
      getJson<{ domains?: number; total_weights?: number }>('/api/v1/predictions/ensemble/weights'),
      getJson<DuoStats>('/api/v1/autonomous-rust/duo/stats'),
      getJson<VerdictInfo>('/api/v1/subagents/verdict'),
      getJson<{ agents?: CapacityAgent[] }>('/api/v1/autonomous-rust/capacity'),
      getJson<{ total?: number; by_status?: Record<string, number> }>(
        '/api/v1/subagents/evolution/status'
      ),
      getJson<{ stages?: StageStats[] }>(`/api/v1/oracle-flow/stages?hours=${hours}`),
      getJson<{ events?: FlowEvent[]; sources?: Record<string, number> }>(
        '/api/v1/oracle-flow/timeline?limit=80'
      ),
    ]);
    setOracle(o);
    setCalibration(c);
    setEnsembleWeights(ew);
    setDuoStats(ds);
    setVerdict(v);
    setCapacity(cap);
    setEvolution(ev);
    setStageStats(ss?.stages ?? null);
    setEvents(tl?.events ?? []);
    setSources(tl?.sources ?? {});
    setLoading(false);
    setRefreshing(false);
  }, [hours]);

  useEffect(() => {
    setIsMounted(true);
    void load();
    const t = setInterval(() => void load(), 15000);
    return () => clearInterval(t);
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
  };

  if (!isMounted || loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <RefreshCw className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debés iniciar sesión para ver el flujo del oráculo</p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  const agents = capacity?.agents ?? [];
  const healthyAgents = agents.filter(
    (a) => (a.capacity_pct_attributable ?? a.capacity_pct ?? 0) >= 80
  ).length;
  const execStage = stageStats?.find((s) => s.stage === 'execution');
  const duoStage = stageStats?.find((s) => s.stage === 'duo');
  const govStage = stageStats?.find((s) => s.stage === 'governance');
  const infraStage = stageStats?.find((s) => s.stage === 'infra');

  const verdictStatus =
    verdict?.verdict === 'green' || verdict?.status === 'green'
      ? 'ok'
      : verdict?.verdict === 'red' || verdict?.status === 'red'
        ? 'down'
        : 'warn';

  const filteredEvents =
    stageFilter === 'all' ? events : events.filter((e) => e.stage === stageFilter);

  return (
    <div className="space-y-8 pb-16">
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <div
        className="relative rounded-3xl overflow-hidden p-8 md:p-10"
        style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 45%, #134e4a 100%)' }}
      >
        <div
          className="absolute top-0 right-0 w-96 h-96 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #34d399, transparent)' }}
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <Workflow className="w-10 h-10 text-emerald-300" />
              <h1 className="text-3xl md:text-4xl font-bold text-white">Oracle Flow</h1>
            </div>
            <p className="text-white/70 text-lg max-w-2xl">
              El flujo completo de inteligencia: oráculo → predictor → duo → ejecución → feedback →
              evolución. Datos en vivo del swarm, refresh cada 15s.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="bg-white/10 border border-white/20 text-white text-sm rounded-xl px-3 py-2"
            >
              {[1, 6, 24, 72, 168].map((h) => (
                <option key={h} value={h} className="bg-slate-900">
                  últimos {h}h
                </option>
              ))}
            </select>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Cadena del flujo ─────────────────────────────────────────── */}
      <div>
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <GitBranch className="w-5 h-5 text-emerald-400" />
          Cadena del flujo
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <StageCard
            stage="oracle"
            icon={<Landmark className="w-4 h-4" />}
            href="/admin/internal/predictions"
            status={oracle?.enabled ? 'ok' : 'down'}
            metrics={[
              { label: 'Estado', value: oracle?.enabled ? 'activo' : 'off' },
              { label: 'Ciclo', value: oracle?.interval_secs ? `${oracle.interval_secs}s` : '—' },
              { label: 'Último', value: `${oracle?.last_cycle?.created ?? 0} creados` },
            ]}
          />
          <FlowArrow />
          <StageCard
            stage="predictor"
            icon={<Brain className="w-4 h-4" />}
            href="/admin/internal/predictions/validation"
            status={calibration?.has_data ? 'ok' : 'warn'}
            metrics={[
              { label: 'Muestras', value: calibration?.samples?.toLocaleString() ?? '—' },
              { label: 'Brier', value: calibration?.brier_score?.toFixed(3) ?? '—' },
              {
                label: 'Isotonic',
                value: calibration?.isotonic?.available
                  ? `fit ${calibration.isotonic.fit_brier?.toFixed(3)}`
                  : '—',
              },
            ]}
          />
          <FlowArrow />
          <StageCard
            stage="duo"
            icon={<Scale className="w-4 h-4" />}
            href="/ide"
            status={
              duoStage?.convergence_rate != null && duoStage.convergence_rate >= 0.4
                ? 'ok'
                : duoStage?.convergence_rate != null
                  ? 'warn'
                  : 'unknown'
            }
            metrics={[
              { label: 'Debates', value: duoStats?.total?.toString() ?? '—' },
              {
                label: 'Convergencia',
                value: pct(duoStats?.convergence_rate ?? duoStage?.convergence_rate),
              },
              {
                label: `(${hours}h)`,
                value: `${duoStage?.converged ?? 0}/${duoStage?.events ?? 0}`,
              },
            ]}
          />
          <FlowArrow />
          <StageCard
            stage="execution"
            icon={<Zap className="w-4 h-4" />}
            href="/admin/internal/swarm-intelligence"
            status={verdictStatus === 'ok' ? 'ok' : verdictStatus === 'down' ? 'down' : 'warn'}
            metrics={[
              { label: 'Agentes', value: `${healthyAgents}/${agents.length} sanos` },
              { label: 'Exits', value: pct(execStage?.success_rate) },
              {
                label: 'p50 wall',
                value:
                  execStage?.wall_ms_p50 != null ? `${Math.round(execStage.wall_ms_p50)}ms` : '—',
              },
            ]}
          />
          <FlowArrow />
          <StageCard
            stage="feedback"
            icon={<Activity className="w-4 h-4" />}
            href="/admin/internal/predictions"
            status={calibration?.drift?.is_drifting ? 'warn' : 'ok'}
            metrics={[
              { label: 'Dominios', value: calibration?.domains_tracked?.toString() ?? '—' },
              { label: 'Drift', value: calibration?.drift?.is_drifting ? 'SÍ' : 'no' },
              {
                label: `(${hours}h)`,
                value: `${stageStats?.find((s) => s.stage === 'feedback')?.events ?? 0} outcomes`,
              },
            ]}
          />
          <FlowArrow />
          <StageCard
            stage="evolution"
            icon={<Dna className="w-4 h-4" />}
            href="/admin/internal/innovation"
            status="ok"
            metrics={[
              { label: 'Propuestas', value: evolution?.total?.toString() ?? '—' },
              {
                label: `(${hours}h)`,
                value: `${stageStats?.find((s) => s.stage === 'evolution')?.events ?? 0} eventos`,
              },
              {
                label: 'Gobernanza',
                value:
                  govStage?.pending_approvals != null ? `${govStage.pending_approvals} pend.` : '—',
              },
            ]}
          />
        </div>

        {/* Verdict strip */}
        {verdict && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-400">Veredicto del sistema:</span>
            <span
              className={`px-3 py-1 rounded-full font-semibold ${
                verdictStatus === 'ok'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : verdictStatus === 'down'
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {verdict.verdict ?? verdict.status ?? 'unknown'}
            </span>
            {(verdict.reasons ?? []).slice(0, 3).map((r, i) => (
              <span key={i} className="text-slate-400 text-xs">
                · {r}
              </span>
            ))}
            {infraStage?.slo_violations != null && infraStage.slo_violations > 0 && (
              <span className="px-3 py-1 rounded-full bg-red-500/20 text-red-300 text-xs font-semibold">
                {infraStage.slo_violations} SLO violations ({hours}h)
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Stats por etapa (ventana) ────────────────────────────────── */}
      {stageStats && stageStats.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Timer className="w-5 h-5 text-sky-400" />
            Actividad por etapa · últimos {hours}h
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {stageStats.map((s) => {
              const meta = STAGE_META[s.stage] ?? STAGE_META.infra;
              return (
                <div key={s.stage} className={`rounded-2xl border p-4 ${meta.bg} ${meta.border}`}>
                  <p className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>
                    {meta.label}
                  </p>
                  <p className="text-2xl font-bold text-slate-100 mt-1">{s.events}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {s.stage === 'execution' &&
                      s.success_rate != null &&
                      `${pct(s.success_rate)} ok`}
                    {s.stage === 'duo' &&
                      s.convergence_rate != null &&
                      `${pct(s.convergence_rate)} convergen`}
                    {s.stage === 'governance' && `${s.pending_approvals ?? 0} approvals pend.`}
                    {s.stage === 'infra' && `${s.slo_violations ?? 0} SLO viol.`}
                    {s.stage === 'feedback' && 'outcomes registrados'}
                    {s.stage === 'evolution' && 'eventos ledger'}
                  </p>
                  {s.coverage_from && (
                    <p className="text-[10px] text-slate-500 mt-1">
                      cobertura desde {fmtAgo(s.coverage_from)} atrás
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {execStage?.top_failing && execStage.top_failing.length > 0 && (
            <div className="mt-3 rounded-2xl border border-white/[0.08] bg-[#0B0F19] p-4">
              <p className="text-sm font-semibold text-slate-300 mb-2 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-red-400" />
                Top task_types con fallos ({hours}h)
              </p>
              <div className="flex flex-wrap gap-2">
                {execStage.top_failing.map((t) => (
                  <span
                    key={t.task_type}
                    className="text-xs px-2 py-1 rounded-lg bg-red-500/10 text-red-300 border border-red-500/20"
                  >
                    {t.task_type}: {t.fail} fails / {pct(t.success_rate)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Timeline ─────────────────────────────────────────────────── */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <CircleDot className="w-5 h-5 text-emerald-400" />
            Timeline del flujo
          </h2>
          <div className="flex items-center gap-2">
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="bg-[#0B0F19] border border-white/10 text-slate-200 text-xs rounded-lg px-2 py-1.5"
            >
              <option value="all">todas las etapas</option>
              {Object.entries(STAGE_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-slate-500">
              fuentes:{' '}
              {Object.entries(sources)
                .map(([k, v]) => `${k}:${v}`)
                .join(' · ')}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F19] divide-y divide-white/[0.04] max-h-[520px] overflow-y-auto">
          {filteredEvents.length === 0 && (
            <div className="p-8 text-center text-slate-500 text-sm">
              Sin eventos en la ventana leída. Los JSONL del swarm se alimentan con la actividad
              normal del sistema.
            </div>
          )}
          {filteredEvents.map((ev, i) => {
            const meta = STAGE_META[ev.stage] ?? STAGE_META.infra;
            return (
              <div
                key={`${ev.ts}-${i}`}
                className="flex items-start gap-3 px-4 py-2.5 hover:bg-white/[0.02]"
              >
                <span className="text-[11px] font-mono text-slate-500 w-16 shrink-0 pt-0.5">
                  {fmtTime(ev.ts)}
                </span>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${meta.bg} ${meta.color} ${meta.border} border`}
                >
                  {meta.label}
                </span>
                <span
                  className={`shrink-0 pt-1 ${
                    ev.success === true
                      ? 'text-emerald-400'
                      : ev.success === false
                        ? 'text-red-400'
                        : 'text-slate-600'
                  }`}
                >
                  {ev.success === true ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : ev.success === false ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </span>
                <p className="text-xs text-slate-300 leading-relaxed flex-1">{ev.summary}</p>
                {ev.agent && (
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">{ev.agent}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Drill-down links ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          {
            href: '/admin/internal/predictions',
            label: 'Motor de Predicción',
            icon: <Brain className="w-4 h-4" />,
          },
          {
            href: '/admin/internal/predictions/validation',
            label: 'Validation Layer',
            icon: <FlaskConical className="w-4 h-4" />,
          },
          {
            href: '/admin/internal/swarm-intelligence',
            label: 'Swarm Intelligence',
            icon: <Sparkles className="w-4 h-4" />,
          },
          {
            href: '/admin/internal/innovation',
            label: 'Evolution Ledger',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
          { href: '/ide', label: 'IDE · Duo Playground', icon: <Scale className="w-4 h-4" /> },
          {
            href: '/admin/internal/monitoring',
            label: 'Monitoreo',
            icon: <Activity className="w-4 h-4" />,
          },
          {
            href: '/admin/internal/metrics',
            label: 'Métricas UMS',
            icon: <Timer className="w-4 h-4" />,
          },
          {
            href: '/admin/internal/system',
            label: 'Sistema',
            icon: <CircleDot className="w-4 h-4" />,
          },
        ].map((l) => (
          <a
            key={l.href}
            href={l.href}
            className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#151B2E] px-4 py-3 text-sm text-slate-300 hover:bg-white/[0.04] hover:text-white transition-colors"
          >
            <span className="text-emerald-400">{l.icon}</span>
            {l.label}
            <ChevronRight className="w-3.5 h-3.5 ml-auto text-slate-600" />
          </a>
        ))}
      </div>
    </div>
  );
}
