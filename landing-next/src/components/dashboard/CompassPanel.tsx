/**
 * CompassPanel — dashboard único del ByeBut Compass.
 *
 * Una sola pantalla con TODO lo que el operador necesita:
 *  - Rumbo (heading cardinal) + modo de autonomía
 *  - 4 campos del Network Compass (score 0-100 + signals auditables)
 *  - Estrategia: north-star metrics vs medición real + oportunidades
 *  - Gaps detectados (severidad + evidencia)
 *  - Acciones del engine (suggested → approve/execute)
 *  - Mapa de servicios (activo/dormido/caído — dormir no es falla)
 *
 * Fuente: GET /api/v1/compass/state (Express → Compass Engine).
 */

'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Lightbulb,
  Repeat,
  TrendingDown,
  TrendingUp,
  Moon,
  Network,
  Play,
  RefreshCw,
  Server,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos (espejo de server/services/compass/types.ts) ────────────────

type FieldId = 'connect' | 'community' | 'coproduce' | 'innovate';

interface FieldSignal {
  key: string;
  label: string;
  value: string | number | boolean | null;
  status: 'ok' | 'degraded' | 'down' | 'asleep' | 'unknown';
  source: string;
  weight?: number;
}

interface CompassField {
  id: FieldId;
  label: string;
  score: number;
  status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  signals: FieldSignal[];
}

interface Gap {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  area: string;
  title: string;
  detail: string;
  evidence: string;
}

interface CompassAction {
  id: string;
  kind: string;
  title: string;
  rationale: string;
  field: FieldId;
  risk: string;
  status: 'suggested' | 'auto_executed' | 'pending_approval' | 'executed' | 'failed' | 'blocked';
  auto: boolean;
  params?: Record<string, unknown>;
  result?: unknown;
  created_at: string;
}

interface ServiceNode {
  service: string;
  port: number;
  role: string;
  governor_state?: string;
  state: string;
  healthy?: boolean;
  latency_ms?: number;
  dormible?: boolean;
  note?: string;
}

interface FieldForecast {
  field: FieldId;
  current: number;
  predicted: number | null;
  delta: number | null;
  trend_per_sweep: number | null;
  confidence: number | null;
  status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
  points_used: number;
}

interface DuoSuggestion {
  field: FieldId;
  pair: string;
  task_type: string;
  proposer: string;
  rationale: string;
  stats: { runs: number; converged: number; converge_rate: number | null } | null;
}

interface CompassDomain {
  id: string;
  label: string;
  status: string;
  backing: string;
  detail: string;
  note: string;
}

interface LearningSummary {
  interventions_total: number;
  last_24h: number;
  improved: number;
  flat: number;
  worsened: number;
  improve_rate: number | null;
  avg_delta: number | null;
  recent: {
    at: string;
    action_id: string;
    kind: string;
    field: FieldId;
    score_before: number | null;
    score_after: number | null;
    delta: number | null;
    verdict: string;
  }[];
  note: string;
}

interface CompassState {
  generated_at: string;
  mode: 'off' | 'observe' | 'recommend' | 'propose' | 'act';
  sweep_duration_ms: number;
  sources: { ok: number; total: number };
  forecasts?: {
    forecasts: FieldForecast[];
    degrading: FieldId[];
    improving: FieldId[];
    insufficient_data: boolean;
  };
  duo?: { suggestions: DuoSuggestion[]; pairs_available: number };
  domains?: CompassDomain[];
  learning?: LearningSummary;
  verdict?: {
    verdict?: string;
    reasons?: string[];
    pending_approvals?: number;
    power_mode?: string;
  } | null;
  fields: CompassField[];
  heading: { direction: string; label: string; rationale: string };
  strategy: {
    portfolio_updated_at: string;
    metrics: {
      id: string;
      objective: string;
      target: string;
      portfolio_current: string;
      measured: { value: string | number | null; status: string; source: string };
    }[];
    opportunities_ranked: {
      id: string;
      title: string;
      status: string;
      score: number;
      overdue: boolean;
    }[];
    trigger_candidates: { hint: string; evidence: string }[];
    replan_proposals?: {
      id: string;
      type: 'replan_trigger' | 'opportunity_review';
      title: string;
      evidence: string;
      suggested_action: string;
    }[];
  } | null;
  actions: CompassAction[];
  gaps: Gap[];
  services: ServiceNode[];
}

// ─── Estilos ───────────────────────────────────────────────────────────

const FIELD_ICONS: Record<FieldId, typeof Network> = {
  connect: Network,
  community: Users,
  coproduce: GitBranch,
  innovate: Lightbulb,
};

const FIELD_COLORS: Record<FieldId, { ring: string; text: string; bg: string; bar: string }> = {
  connect: {
    ring: 'border-sky-500/40',
    text: 'text-sky-300',
    bg: 'bg-sky-500/10',
    bar: 'bg-sky-400',
  },
  community: {
    ring: 'border-orange-500/40',
    text: 'text-orange-300',
    bg: 'bg-orange-500/10',
    bar: 'bg-orange-400',
  },
  coproduce: {
    ring: 'border-amber-500/40',
    text: 'text-amber-300',
    bg: 'bg-amber-500/10',
    bar: 'bg-amber-400',
  },
  innovate: {
    ring: 'border-emerald-500/40',
    text: 'text-emerald-300',
    bg: 'bg-emerald-500/10',
    bar: 'bg-emerald-400',
  },
};

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-400';
  if (score >= 40) return 'text-amber-400';
  return 'text-red-400';
}

function signalDot(status: string): string {
  switch (status) {
    case 'ok':
      return 'bg-emerald-400';
    case 'degraded':
      return 'bg-amber-400';
    case 'down':
      return 'bg-red-400';
    case 'asleep':
      return 'bg-sky-400';
    default:
      return 'bg-slate-500';
  }
}

function svcStyle(state: string): { dot: string; text: string; label: string } {
  switch (state) {
    case 'active':
      return { dot: 'bg-emerald-400', text: 'text-emerald-300', label: 'activo' };
    case 'asleep':
      return { dot: 'bg-sky-400', text: 'text-sky-300', label: 'dormido' };
    case 'waking':
      return { dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300', label: 'despertando' };
    case 'standby':
      return { dot: 'bg-slate-400', text: 'text-slate-300', label: 'standby' };
    case 'down':
      return { dot: 'bg-red-400', text: 'text-red-300', label: 'caído' };
    default:
      return { dot: 'bg-slate-500', text: 'text-slate-400', label: state };
  }
}

function gapBorder(sev: string): string {
  switch (sev) {
    case 'critical':
      return 'border-red-500/40';
    case 'warning':
      return 'border-amber-500/40';
    default:
      return 'border-slate-700';
  }
}

const MODE_BADGE: Record<string, string> = {
  observe: 'bg-slate-700/60 text-slate-300',
  recommend: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
  propose: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  act: 'bg-red-500/15 text-red-300 border border-red-500/30',
  off: 'bg-slate-800 text-slate-500',
};

// ─── Sub-componentes ──────────────────────────────────────────────────

function FieldCard({
  field,
  open,
  onToggle,
}: {
  field: CompassField;
  open: boolean;
  onToggle: () => void;
}) {
  const Icon = FIELD_ICONS[field.id];
  const c = FIELD_COLORS[field.id];
  return (
    <div className={`rounded-xl border ${c.ring} ${c.bg} p-4`}>
      <button onClick={onToggle} className="w-full text-left">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon className={`w-4 h-4 ${c.text}`} />
            <span className="text-sm font-medium text-slate-200">{field.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-2xl font-bold ${scoreColor(field.score)}`}>{field.score}</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </div>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div className={`h-full ${c.bar} transition-all`} style={{ width: `${field.score}%` }} />
        </div>
        <div className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">
          {field.status}
        </div>
      </button>
      {open && (
        <div className="mt-3 space-y-1.5 border-t border-slate-700/50 pt-3">
          {field.signals.map((s) => (
            <div key={s.key} className="flex items-start gap-2 text-xs">
              <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${signalDot(s.status)}`} />
              <div className="min-w-0 flex-1">
                <div className="text-slate-300 truncate">{s.label}</div>
                <div className="text-slate-500 truncate">
                  {String(s.value)} <span className="text-slate-600">· {s.source}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Panel principal ──────────────────────────────────────────────────

export default function CompassPanel() {
  const [state, setState] = useState<CompassState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openField, setOpenField] = useState<FieldId | null>(null);
  const [openSection, setOpenSection] = useState<string>('gaps');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(async (force = false) => {
    setRefreshing(true);
    try {
      const res = await authenticatedFetch(`/api/v1/compass/state${force ? '?force=1' : ''}`);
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
      const res = await authenticatedFetch('/api/v1/compass/sweep', { method: 'POST' });
      if (res.ok) setState(await res.json());
    } finally {
      setRefreshing(false);
    }
  };

  const approve = async (id: string) => {
    setBusyAction(id);
    setMsg(null);
    try {
      const res = await authenticatedFetch(`/api/v1/compass/actions/${id}/approve`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      setMsg(res.ok ? `✓ acción ${data.status ?? 'ejecutada'}` : `✗ ${data.error ?? res.status}`);
      await load(true);
    } catch {
      setMsg('✗ error de red');
    } finally {
      setBusyAction(null);
    }
  };

  const setMode = async (mode: string) => {
    await authenticatedFetch('/api/v1/compass/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
    await load(true);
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
        Compass no disponible — el endpoint /api/v1/compass/state no responde.
      </div>
    );
  }

  const pendingActions = state.actions.filter((a) => a.status === 'pending_approval');
  const suggestedActions = state.actions.filter((a) => a.status === 'suggested');
  const criticalGaps = state.gaps.filter((g) => g.severity === 'critical');

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Compass className="w-7 h-7 text-emerald-400" />
            ByeBut Compass
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            Navegación estratégica de la red: 4 campos · gaps · acciones · rumbo
            <span className="text-slate-500">
              {' '}
              · sweep {state.sweep_duration_ms}ms ·{' '}
              {new Date(state.generated_at).toLocaleTimeString()}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-3 py-1.5 rounded-lg text-xs font-medium ${MODE_BADGE[state.mode]}`}>
            modo: {state.mode}
          </span>
          {(['observe', 'recommend', 'propose'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                state.mode === m
                  ? 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10'
                  : 'border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 border ${
              autoRefresh
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> Auto
          </button>
          <button
            onClick={sweep}
            disabled={refreshing}
            className="px-4 py-1.5 bg-slate-800 text-slate-200 rounded-lg text-sm flex items-center gap-2 hover:bg-slate-700 disabled:opacity-50 border border-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Sweep
          </button>
        </div>
      </div>

      {msg && (
        <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-slate-200">
          {msg}
        </div>
      )}

      {/* Rumbo + veredicto */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-slate-900/60 p-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full border-2 border-emerald-500/40 flex items-center justify-center">
              <Compass className="w-8 h-8 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-500">Rumbo actual</div>
              <div className="text-3xl font-bold text-white">{state.heading.label}</div>
              <div className="text-sm text-slate-400 mt-1">{state.heading.rationale}</div>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-6">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-2">
            Veredicto del swarm
          </div>
          {state.verdict ? (
            <>
              <div
                className={`text-2xl font-bold ${
                  state.verdict.verdict === 'green'
                    ? 'text-emerald-400'
                    : state.verdict.verdict === 'red'
                      ? 'text-red-400'
                      : 'text-amber-400'
                }`}
              >
                {state.verdict.verdict?.toUpperCase() ?? 'N/D'}
              </div>
              <div className="text-xs text-slate-400 mt-1 space-y-0.5">
                <div>power mode: {state.verdict.power_mode ?? '—'}</div>
                {(state.verdict.pending_approvals ?? 0) > 0 && (
                  <div className="text-amber-300">
                    {state.verdict.pending_approvals} aprobaciones pendientes
                  </div>
                )}
                {state.verdict.reasons?.slice(0, 3).map((r, i) => (
                  <div key={i} className="text-slate-500 truncate">
                    • {r}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-slate-500 text-sm">sin datos del verificador</div>
          )}
        </div>
      </div>

      {/* 4 campos */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400" /> Los 4 campos del compás
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {state.fields.map((f) => (
            <FieldCard
              key={f.id}
              field={f}
              open={openField === f.id}
              onToggle={() => setOpenField(openField === f.id ? null : f.id)}
            />
          ))}
        </div>
      </div>

      {/* Forecast + Duo + Dominios + Loop */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Forecast */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-sky-400" /> Forecast 24h
          </div>
          {state.forecasts?.insufficient_data ? (
            <p className="text-xs text-slate-500">
              Historia insuficiente — se necesitan ≥5 sweeps para proyectar.
            </p>
          ) : (
            <div className="space-y-1.5">
              {state.forecasts?.forecasts.map((f) => (
                <div key={f.field} className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 w-20 truncate">{f.field}</span>
                  <span className="text-slate-500">
                    {f.current}→{f.predicted ?? '—'}
                  </span>
                  {f.delta !== null && f.delta !== 0 && (
                    <span
                      className={`flex items-center ${f.delta > 0 ? 'text-emerald-400' : 'text-red-400'}`}
                    >
                      {f.delta > 0 ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : (
                        <TrendingDown className="w-3 h-3" />
                      )}
                      {Math.abs(f.delta)}
                    </span>
                  )}
                  {f.confidence !== null && (
                    <span className="text-slate-600 text-[10px]">r²={f.confidence}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Duo dinámico */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-violet-400" /> Co-producción sugerida
          </div>
          {!state.duo || state.duo.suggestions.length === 0 ? (
            <p className="text-xs text-slate-500">
              {state.duo ? 'Todos los campos sanos — sin dúo sugerido.' : 'sin datos'}
            </p>
          ) : (
            <div className="space-y-2">
              {state.duo.suggestions.map((d) => (
                <div key={d.pair} className="text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-200 font-medium">{d.pair}</span>
                    <span className="text-slate-500">para {d.field}</span>
                  </div>
                  <div className="text-slate-500 text-[10px] mt-0.5">
                    {d.proposer} ↔ verifiers
                    {d.stats ? ` · ${d.stats.runs} runs` : ' · sin corridas'}
                  </div>
                </div>
              ))}
              <div className="text-[10px] text-slate-600">
                {state.duo.pairs_available} pares disponibles · se ejecutan vía acción aprobada
              </div>
            </div>
          )}
        </div>

        {/* Dominios */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-emerald-400" /> Dominios del portfolio
          </div>
          {!state.domains || state.domains.length === 0 ? (
            <p className="text-xs text-slate-500">sin datos</p>
          ) : (
            <div className="space-y-1.5">
              {state.domains.map((d) => (
                <div key={d.id} className="flex items-center gap-2 text-xs">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${signalDot(d.status)}`} />
                  <span className="text-slate-300 flex-1 truncate">{d.label}</span>
                  <span className="text-[10px] text-slate-600">{d.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Loop cerrado */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1.5">
            <Repeat className="w-3.5 h-3.5 text-amber-400" /> Loop de aprendizaje
          </div>
          {!state.learning || state.learning.interventions_total === 0 ? (
            <p className="text-xs text-slate-500">
              Sin intervenciones medidas todavía — se registran al ejecutar acciones.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-300">{state.learning.interventions_total}</span>
                <span className="text-slate-500">intervenciones</span>
                <span className="text-slate-600">· {state.learning.last_24h} hoy</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-emerald-400">{state.learning.improved}↑</span>
                <span className="text-slate-500">mejoraron</span>
                <span className="text-red-400">{state.learning.worsened}↓</span>
                <span className="text-slate-500">empeoraron</span>
              </div>
              {state.learning.improve_rate !== null && (
                <div className="text-[10px] text-slate-500">
                  improve rate {(state.learning.improve_rate * 100).toFixed(0)}% · avg delta{' '}
                  {state.learning.avg_delta}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Gaps + Estrategia + Acciones + Servicios */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Gaps */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60">
          <button
            onClick={() => setOpenSection(openSection === 'gaps' ? '' : 'gaps')}
            className="w-full flex items-center justify-between p-5 text-left"
          >
            <h3 className="font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              Gaps detectados
              {criticalGaps.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 text-xs">
                  {criticalGaps.length} críticos
                </span>
              )}
              <span className="text-slate-500 text-sm font-normal">({state.gaps.length})</span>
            </h3>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${openSection === 'gaps' ? 'rotate-180' : ''}`}
            />
          </button>
          {openSection === 'gaps' && (
            <div className="px-5 pb-5 space-y-2 max-h-96 overflow-y-auto">
              {state.gaps.length === 0 && (
                <p className="text-sm text-slate-500">Sin gaps — la red está conectada.</p>
              )}
              {state.gaps.map((g) => (
                <div
                  key={g.id}
                  className={`rounded-lg border ${gapBorder(g.severity)} bg-slate-800/40 p-3`}
                >
                  <div className="flex items-center gap-2">
                    {g.severity === 'critical' ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span className="text-sm font-medium text-slate-200">{g.title}</span>
                    <span className="ml-auto text-[10px] text-slate-500">{g.area}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{g.detail}</p>
                  <p className="text-[10px] text-slate-600 mt-1 font-mono truncate">{g.evidence}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Acciones */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60">
          <button
            onClick={() => setOpenSection(openSection === 'actions' ? '' : 'actions')}
            className="w-full flex items-center justify-between p-5 text-left"
          >
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Play className="w-5 h-5 text-sky-400" />
              Acciones del engine
              {pendingActions.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-xs">
                  {pendingActions.length} por aprobar
                </span>
              )}
            </h3>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${openSection === 'actions' ? 'rotate-180' : ''}`}
            />
          </button>
          {openSection === 'actions' && (
            <div className="px-5 pb-5 space-y-2 max-h-96 overflow-y-auto">
              {state.actions.length === 0 && (
                <p className="text-sm text-slate-500">Sin acciones — todo en orden.</p>
              )}
              {[...pendingActions, ...suggestedActions].map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-slate-700/60 bg-slate-800/40 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-200">{a.title}</span>
                    <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-400">
                      {a.risk}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{a.rationale}</p>
                  {a.status === 'pending_approval' ? (
                    <button
                      disabled={busyAction === a.id}
                      onClick={() => approve(a.id)}
                      className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {busyAction === a.id ? 'Ejecutando…' : 'Aprobar y ejecutar'}
                    </button>
                  ) : (
                    <div className="mt-2 text-[10px] text-slate-500">
                      status: {a.status} {a.auto ? '· auto-ejecutable' : '· requiere aprobación'}
                    </div>
                  )}
                </div>
              ))}
              {state.actions.filter(
                (a) =>
                  a.status === 'executed' || a.status === 'auto_executed' || a.status === 'failed'
              ).length > 0 && (
                <details className="text-xs text-slate-500">
                  <summary className="cursor-pointer hover:text-slate-300">
                    Historial (
                    {
                      state.actions.filter((a) =>
                        ['executed', 'auto_executed', 'failed'].includes(a.status)
                      ).length
                    }
                    )
                  </summary>
                  <div className="mt-2 space-y-1 font-mono text-[10px]">
                    {state.actions
                      .filter((a) => ['executed', 'auto_executed', 'failed'].includes(a.status))
                      .slice(-10)
                      .map((a) => (
                        <div
                          key={a.id}
                          className={a.status === 'failed' ? 'text-red-400' : 'text-slate-500'}
                        >
                          {a.status === 'failed' ? '✗' : '✓'} {a.title}
                        </div>
                      ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Estrategia + Servicios */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Estrategia */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60">
          <button
            onClick={() => setOpenSection(openSection === 'strategy' ? '' : 'strategy')}
            className="w-full flex items-center justify-between p-5 text-left"
          >
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-violet-400" />
              Alineación estratégica
              {state.strategy && (
                <span className="text-slate-500 text-sm font-normal">
                  portfolio {state.strategy.portfolio_updated_at}
                </span>
              )}
            </h3>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${openSection === 'strategy' ? 'rotate-180' : ''}`}
            />
          </button>
          {openSection === 'strategy' && (
            <div className="px-5 pb-5 space-y-4 max-h-[28rem] overflow-y-auto">
              {!state.strategy ? (
                <p className="text-sm text-slate-500">
                  Portfolio no encontrado (.harness/strategy/portfolio.json).
                </p>
              ) : (
                <>
                  {state.strategy.metrics.length > 0 && (
                    <div>
                      <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">
                        North-star metrics
                      </div>
                      <div className="space-y-1.5">
                        {state.strategy.metrics.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center gap-2 text-xs bg-slate-800/40 rounded-lg px-3 py-2"
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${signalDot(m.measured.status)}`}
                            />
                            <span className="text-slate-300 font-mono">{m.id}</span>
                            <span className="text-slate-500 truncate flex-1">{m.objective}</span>
                            <span className="text-slate-200 font-medium">
                              {m.measured.value !== null ? String(m.measured.value) : '—'}
                            </span>
                            <span className="text-slate-600">/ {m.target}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {state.strategy.opportunities_ranked.length > 0 && (
                    <div>
                      <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">
                        Oportunidades rankeadas
                      </div>
                      <div className="space-y-1.5">
                        {state.strategy.opportunities_ranked.slice(0, 5).map((o) => (
                          <div
                            key={o.id}
                            className="flex items-center gap-2 text-xs bg-slate-800/40 rounded-lg px-3 py-2"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                            <span className="text-slate-300 flex-1 truncate">{o.title}</span>
                            <span className="text-slate-500">{o.score}</span>
                            {o.overdue && (
                              <span className="text-amber-400 text-[10px]">vencida</span>
                            )}
                            <span className="text-[10px] text-slate-600">{o.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {state.strategy.trigger_candidates.length > 0 && (
                    <div>
                      <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">
                        Triggers activos
                      </div>
                      <div className="space-y-1.5">
                        {state.strategy.trigger_candidates.map((t, i) => (
                          <div
                            key={i}
                            className="text-xs bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2"
                          >
                            <div className="text-amber-300/80">{t.hint}</div>
                            <div className="text-slate-500 font-mono text-[10px] mt-0.5 truncate">
                              {t.evidence}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {state.strategy.replan_proposals &&
                    state.strategy.replan_proposals.length > 0 && (
                      <div>
                        <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">
                          Propuestas de re-planificación
                        </div>
                        <div className="space-y-1.5">
                          {state.strategy.replan_proposals.map((p) => (
                            <div
                              key={p.id}
                              className="text-xs bg-violet-500/5 border border-violet-500/20 rounded-lg px-3 py-2"
                            >
                              <div className="text-violet-300/90">{p.title}</div>
                              <div className="text-slate-500 font-mono text-[10px] mt-0.5 truncate">
                                {p.evidence}
                              </div>
                              <div className="text-slate-600 text-[10px] mt-0.5">
                                → {p.suggested_action}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Servicios */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60">
          <button
            onClick={() => setOpenSection(openSection === 'services' ? '' : 'services')}
            className="w-full flex items-center justify-between p-5 text-left"
          >
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-sky-400" />
              Mapa de servicios
              <span className="text-slate-500 text-sm font-normal">
                {state.sources.ok}/{state.sources.total} activos
              </span>
            </h3>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${openSection === 'services' ? 'rotate-180' : ''}`}
            />
          </button>
          {openSection === 'services' && (
            <div className="px-5 pb-5 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[28rem] overflow-y-auto">
              {state.services.map((s) => {
                const st = svcStyle(s.state);
                return (
                  <div
                    key={s.service}
                    className="bg-slate-800/40 border border-slate-700/50 rounded-lg px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200 truncate">
                        {s.service}
                      </span>
                      <span className={`flex items-center gap-1 text-[10px] ${st.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 flex gap-2">
                      <span>:{s.port}</span>
                      <span>{s.role}</span>
                      {s.latency_ms !== undefined && <span>{s.latency_ms}ms</span>}
                      {s.dormible && <span className="text-slate-600">dormible</span>}
                    </div>
                    {s.note && (
                      <div className="text-[10px] text-amber-500/80 mt-0.5 truncate">{s.note}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer meta */}
      <div className="text-[10px] text-slate-600 flex items-center gap-4 flex-wrap">
        <span className="flex items-center gap-1">
          <Database className="w-3 h-3" /> .agents/data/compass/
        </span>
        <span>mode override: .agents/data/compass/mode.json</span>
        <span>BYEBUT_COMPASS_MODE env: {state.mode}</span>
        <span className="flex items-center gap-1">
          <Cpu className="w-3 h-3" /> {state.sweep_duration_ms}ms/sweep
        </span>
      </div>
    </div>
  );
}
