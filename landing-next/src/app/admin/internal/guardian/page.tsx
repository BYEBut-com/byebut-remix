'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Scale,
  Activity,
  Lightbulb,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';

// ─── Tipos del briefing (espejo del JSON que emite GuardianBriefingAgent) ───

interface ApprovalItem {
  id: string;
  agent?: string;
  action?: string;
  risk?: string;
  age_hours?: number;
  plain?: string;
}

interface PriorityItem {
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: string;
  title: string;
  plain?: string;
  impact?: string;
  action?: string;
  requires_approval?: boolean;
  approval_id?: string;
  source?: string;
}

interface ChecklistItem {
  item: string;
  status: 'done' | 'missing' | 'placeholder' | 'skipped' | string;
  plain?: string;
  evidence?: string;
}

interface LaunchGate {
  token?: string;
  status?: string;
  blockers?: string[];
  checklist?: ChecklistItem[];
  note?: string;
}

interface Briefing {
  kind: string;
  generated_at: string;
  headline: string;
  status: 'ok' | 'attention' | 'critical' | string;
  executive_summary?: string;
  awaiting_approval?: ApprovalItem[];
  priority_items?: PriorityItem[];
  launch_gate?: LaunchGate;
  operations?: {
    agents?: {
      total_events?: number;
      top_failing_agents?: { agent?: string; failure_rate?: number; executions?: number }[];
      recent_failures?: { agent_name?: string; task_type?: string; timestamp?: string }[];
    };
    docs_freshness?: { totals?: Record<string, number> } | null;
    env_drift?: { totals?: Record<string, number> } | null;
    wiring_audit?: { summary?: Record<string, number>; generated_at?: string } | null;
  };
  opportunities?: { title?: string; plain?: string; confidence?: number; source?: string }[];
  next_actions?: { action?: string; why?: string; via?: string; effort?: string }[];
  glossary?: Record<string, string>;
  sources?: string[];
  disclaimer?: string;
}

const POLL_MS = 60_000;

const PRIORITY_STYLE: Record<string, string> = {
  critical: 'bg-red-500/15 text-red-300 border-red-500/30',
  high: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  medium: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  low: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

const CHECKLIST_STYLE: Record<string, string> = {
  done: 'text-emerald-300',
  missing: 'text-red-300',
  placeholder: 'text-amber-300',
  skipped: 'text-slate-400',
};

export default function GuardianPage() {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyApproval, setBusyApproval] = useState<string | null>(null);
  const [showGlossary, setShowGlossary] = useState(false);
  const [showOps, setShowOps] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/guardian/briefing');
      if (res.status === 404) {
        setNotFound(true);
        setBriefing(null);
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error ${res.status}`);
      }
      const data = (await res.json()) as Briefing;
      setBriefing(data);
      setNotFound(false);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el briefing');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    timer.current = setInterval(() => load(true), POLL_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/guardian/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error ${res.status}`);
      }
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falló la regeneración');
    } finally {
      setRefreshing(false);
    }
  };

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setBusyApproval(id);
    try {
      const res = await authenticatedFetch(
        `/api/v1/autonomous-rust/repair-approvals/${encodeURIComponent(id)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, decided_by: 'guardian-ui' }),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error ${res.status}`);
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falló la decisión');
    } finally {
      setBusyApproval(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-1/3 rounded bg-white/10" />
          <div className="h-40 rounded bg-white/5" />
          <div className="h-24 rounded bg-white/5" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h1 className="text-2xl font-bold text-slate-100">Guardian — tu briefing</h1>
            {briefing && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  briefing.status === 'critical'
                    ? 'border-red-500/40 bg-red-500/15 text-red-300'
                    : briefing.status === 'attention'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {briefing.status === 'critical' ? 'Crítico' : briefing.status === 'attention' ? 'Atención' : 'Todo en orden'}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Resumen priorizado de todo el sistema — agentes, aprobaciones, documentación y lanzamiento del token.
          </p>
          {briefing?.generated_at && (
            <p className="mt-1 text-xs text-slate-500">
              Generado: {new Date(briefing.generated_at).toLocaleString('es-UY')}
            </p>
          )}
        </div>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Generando…' : 'Actualizar ahora'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {notFound && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-6 text-center">
          <p className="text-amber-200">
            Todavía no hay briefing generado. El agente corre solo cada 6 horas —
            o podés generar uno ahora con el botón &quot;Actualizar ahora&quot;.
          </p>
          <button
            onClick={refresh}
            disabled={refreshing}
            className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            Generar briefing
          </button>
        </div>
      )}

      {briefing && (
        <>
          {/* Titular + resumen */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-lg font-semibold text-slate-100">{briefing.headline}</h2>
            {briefing.executive_summary && (
              <p className="mt-2 text-sm text-slate-400">{briefing.executive_summary}</p>
            )}
          </section>

          {/* Aprobaciones pendientes — lo primero que necesita el humano */}
          {(briefing.awaiting_approval?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-amber-200">
                <Clock className="h-4 w-4" />
                Esperando tu decisión ({briefing.awaiting_approval!.length})
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Acciones que el sistema no ejecuta solo — necesitan tu OK explícito.
              </p>
              <ul className="mt-3 space-y-3">
                {briefing.awaiting_approval!.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-200">
                        {a.agent} → <span className="font-mono text-xs">{a.action}</span>
                        {a.risk && (
                          <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                            {a.risk}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">{a.plain}</p>
                      {typeof a.age_hours === 'number' && (
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          esperando hace {a.age_hours}h
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => decide(a.id, 'approve')}
                        disabled={busyApproval === a.id}
                        className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Aprobar
                      </button>
                      <button
                        onClick={() => decide(a.id, 'deny')}
                        disabled={busyApproval === a.id}
                        className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-50"
                      >
                        Rechazar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Prioridades */}
          {(briefing.priority_items?.length ?? 0) > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Lo que tenés que saber
              </h2>
              {briefing.priority_items!.map((item, i) => (
                <article
                  key={i}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLE[item.priority] ?? PRIORITY_STYLE.low}`}
                    >
                      {item.priority}
                    </span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {item.status}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-100">{item.title}</h3>
                  </div>
                  {item.plain && <p className="mt-2 text-sm text-slate-300">{item.plain}</p>}
                  {item.impact && (
                    <p className="mt-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-400">Impacto:</span> {item.impact}
                    </p>
                  )}
                  {item.action && (
                    <p className="mt-1 text-xs text-emerald-300/90">
                      <span className="font-medium">Qué hacer:</span> {item.action}
                    </p>
                  )}
                  {item.source && (
                    <p className="mt-1 text-[10px] text-slate-600">fuente: {item.source}</p>
                  )}
                </article>
              ))}
            </section>
          )}

          {/* Lanzamiento $BYE */}
          {briefing.launch_gate && (
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
                <Scale className="h-4 w-4 text-violet-400" />
                Lanzamiento {briefing.launch_gate.token ?? '$BYE'}
                <span
                  className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    briefing.launch_gate.status === 'ready_for_legal_review'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {briefing.launch_gate.status === 'ready_for_legal_review'
                    ? 'listo para revisión legal'
                    : briefing.launch_gate.status === 'incomplete'
                      ? 'incompleto'
                      : briefing.launch_gate.status}
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">{briefing.launch_gate.note}</p>
              <ul className="mt-3 space-y-2">
                {(briefing.launch_gate.checklist ?? []).map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    {c.status === 'done' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${CHECKLIST_STYLE[c.status] ?? 'text-slate-500'}`} />
                    )}
                    <div>
                      <span className={CHECKLIST_STYLE[c.status] ?? 'text-slate-300'}>
                        {c.item}
                      </span>
                      {c.plain && <span className="text-slate-500"> — {c.plain}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Operaciones — colapsable */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03]">
            <button
              onClick={() => setShowOps(!showOps)}
              className="flex w-full items-center justify-between p-4 text-left"
            >
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
                <Activity className="h-4 w-4 text-sky-400" />
                Estado de las operaciones (agentes, docs, variables, conexiones)
              </h2>
              {showOps ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
            </button>
            {showOps && briefing.operations && (
              <div className="grid gap-3 border-t border-white/10 p-4 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="font-medium text-slate-300">Agentes</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {briefing.operations.agents?.total_events ?? 0} eventos registrados
                  </p>
                  {(briefing.operations.agents?.top_failing_agents?.length ?? 0) > 0 && (
                    <ul className="mt-2 space-y-1">
                      {briefing.operations.agents!.top_failing_agents!.map((a, i) => (
                        <li key={i} className="text-xs text-amber-300/90">
                          {a.agent}: {Math.round((a.failure_rate ?? 0) * 100)}% fallos
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="font-medium text-slate-300">Documentación</p>
                  {briefing.operations.docs_freshness?.totals ? (
                    <p className="mt-1 text-xs text-slate-400">
                      {briefing.operations.docs_freshness.totals.docs_stale ?? 0} docs desactualizados
                      {' · '}
                      {briefing.operations.docs_freshness.totals.docs_broken_refs ?? 0} referencias rotas
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">sin reporte todavía</p>
                  )}
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="font-medium text-slate-300">Variables de entorno</p>
                  {briefing.operations.env_drift?.totals ? (
                    <p className="mt-1 text-xs text-slate-400">
                      {briefing.operations.env_drift.totals.missing_required ?? 0} requeridas faltan
                      {' · '}
                      {briefing.operations.env_drift.totals.empty_values ?? 0} vacías
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">sin reporte todavía</p>
                  )}
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="font-medium text-slate-300">Cableado frontend↔backend</p>
                  {briefing.operations.wiring_audit?.summary ? (
                    <p className="mt-1 text-xs text-slate-400">
                      {briefing.operations.wiring_audit.summary.frontend_calls_missing_backend ?? 0} llamadas sin backend
                      {' · '}
                      generado {briefing.operations.wiring_audit.generated_at?.slice(0, 10)}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">sin reporte todavía</p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Oportunidades */}
          {(briefing.opportunities?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
                <Lightbulb className="h-4 w-4 text-yellow-400" />
                Señales de mercado
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Hallazgos de investigación web ya recolectados por los agentes — validar antes de actuar.
              </p>
              <ul className="mt-3 space-y-2">
                {briefing.opportunities!.map((o, i) => (
                  <li key={i} className="rounded-lg bg-black/20 p-3 text-sm text-slate-300">
                    {o.plain ?? o.title}
                    {typeof o.confidence === 'number' && (
                      <span className="ml-2 text-[10px] text-slate-500">
                        confianza {Math.round(o.confidence * 100)}%
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Próximos pasos */}
          {(briefing.next_actions?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
              <h2 className="text-base font-semibold text-emerald-200">Próximos pasos sugeridos</h2>
              <ol className="mt-3 space-y-2">
                {briefing.next_actions!.map((n, i) => (
                  <li key={i} className="text-sm text-slate-300">
                    <span className="font-medium text-emerald-300">{i + 1}.</span> {n.action}
                    {n.why && <span className="text-slate-500"> — {n.why}</span>}
                    {n.via && (
                      <span className="ml-1 text-xs text-sky-300/80">({n.via})</span>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Glosario + fuentes + disclaimer */}
          <section className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
            <button
              onClick={() => setShowGlossary(!showGlossary)}
              className="flex w-full items-center justify-between text-left"
            >
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                <BookOpen className="h-4 w-4 text-slate-400" />
                Glosario — términos explicados
              </h2>
              {showGlossary ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
            </button>
            {showGlossary && briefing.glossary && (
              <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                {Object.entries(briefing.glossary).map(([term, def]) => (
                  <div key={term} className="rounded bg-black/20 p-2">
                    <dt className="font-mono font-medium text-slate-300">{term}</dt>
                    <dd className="mt-0.5 text-slate-500">{def}</dd>
                  </div>
                ))}
              </dl>
            )}
            {briefing.sources && briefing.sources.length > 0 && (
              <p className="mt-3 text-[10px] text-slate-600">
                Fuentes: {briefing.sources.join(' · ')}
              </p>
            )}
            {briefing.disclaimer && (
              <p className="mt-2 border-t border-white/10 pt-2 text-[11px] italic text-slate-500">
                {briefing.disclaimer}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
