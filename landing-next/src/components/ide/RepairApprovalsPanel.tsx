'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  ShieldCheck,
  ShieldAlert,
  Check,
  X,
  RefreshCw,
  Clock,
  Bot,
  Wrench,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

// ─── Types (espejo de repair_policy.rs Approval) ─────────────────────────

type RiskLevel = 'read_only' | 'safe_write' | 'process_control' | 'destructive';
type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'executed';

interface RepairApproval {
  id: string;
  fingerprint: string;
  agent: string;
  action: string;
  params: Record<string, unknown>;
  risk: RiskLevel;
  status: ApprovalStatus;
  task_id?: string | null;
  requested_at: string;
  decided_at?: string | null;
  decided_by?: string | null;
  execution_result?: Record<string, unknown> | null;
}

interface ListResponse {
  approvals: RepairApproval[];
  total: number;
  pending: number;
}

interface DecisionResponse {
  approval: RepairApproval;
  executed: boolean;
  execution?: {
    success?: boolean;
    result?: Record<string, unknown>;
    error?: string | null;
  };
  error?: string;
}

const POLL_MS = 15_000;

const RISK_STYLE: Record<RiskLevel, { label: string; cls: string }> = {
  read_only: { label: 'read_only', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  safe_write: { label: 'safe_write', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  process_control: { label: 'process_control', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  destructive: { label: 'destructive', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
};

const STATUS_STYLE: Record<ApprovalStatus, string> = {
  pending: 'text-amber-300',
  approved: 'text-sky-300',
  denied: 'text-slate-400',
  executed: 'text-emerald-300',
};

function ageLabel(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diffMin = Math.max(0, Math.floor((Date.now() - then) / 60_000));
  if (diffMin < 1) return 'ahora';
  if (diffMin < 60) return `hace ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

function executionSummary(a: RepairApproval): string | null {
  const er = a.execution_result as Record<string, unknown> | null | undefined;
  if (!er) return null;
  // La execution_result guarda el SubagentResult serializado.
  const inner = (er.result ?? er) as Record<string, unknown>;
  const result = inner.result ?? inner;
  if (typeof result === 'object' && result !== null) {
    const r = result as Record<string, unknown>;
    return typeof r.result === 'string' ? r.result : JSON.stringify(r).slice(0, 120);
  }
  return null;
}

export default function RepairApprovalsPanel() {
  const [approvals, setApprovals] = useState<RepairApproval[]>([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/repair-approvals');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          body.error || `Error ${res.status} al consultar approvals`
        );
      }
      const data = (await res.json()) as ListResponse;
      setApprovals(data.approvals ?? []);
      setPending(data.pending ?? 0);
      setError(null);
      setLastSync(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo conectar con el sidecar');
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

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setBusyId(id);
    try {
      const res = await authenticatedFetch(
        `/api/v1/autonomous-rust/repair-approvals/${encodeURIComponent(id)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, decided_by: 'ide-ui' }),
        }
      );
      const data = (await res.json()) as DecisionResponse;
      if (!res.ok) {
        throw new Error(data.error || `Error ${res.status} al decidir`);
      }
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falló la decisión');
      await load(true);
    } finally {
      setBusyId(null);
    }
  };

  const pendingList = approvals.filter((a) => a.status === 'pending');
  const history = approvals
    .filter((a) => a.status !== 'pending')
    .sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''))
    .slice(0, 15);

  return (
    <section className="h-full min-h-screen overflow-y-auto bg-[#0B0F19] text-slate-100 select-text">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 p-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="text-[10px] uppercase tracking-[0.18em] text-emerald-400 font-semibold">
              Autoreparación
            </span>
            {pending > 0 && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                {pending} pendiente{pending === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <h1 className="mt-0.5 text-sm font-semibold text-white">
            Cola de aprobaciones de reparación
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Acciones de riesgo que el sistema detectó y necesita tu OK para ejecutar.
            Polling cada 15s
            {lastSync ? ` · última sync ${lastSync.toLocaleTimeString()}` : ''}
          </p>
        </div>
        <button
          onClick={() => load()}
          className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refrescar
        </button>
      </header>

      {error && (
        <div className="m-3 flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-[12px] text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-3 p-3">
        {/* ─── Pendientes ─── */}
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          Requieren tu decisión ({pendingList.length})
        </h2>

        {pendingList.length === 0 && !loading && (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-center text-[12px] text-emerald-300">
            Nada pendiente — el sistema no necesita aprobación ahora.
          </div>
        )}

        {pendingList.map((a) => {
          const risk = RISK_STYLE[a.risk] ?? RISK_STYLE.destructive;
          const isOpen = expanded === a.id;
          const busy = busyId === a.id;
          return (
            <article
              key={a.id}
              className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Bot className="h-4 w-4 text-sky-400" />
                <span className="text-[12px] font-semibold text-white">{a.agent}</span>
                <Wrench className="h-3.5 w-3.5 text-slate-500" />
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-sky-300">
                  {a.action}
                </code>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${risk.cls}`}
                >
                  {risk.label}
                </span>
                <span className="ml-auto flex items-center gap-1 text-[10px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {ageLabel(a.requested_at)}
                </span>
              </div>

              <button
                onClick={() => setExpanded(isOpen ? null : a.id)}
                className="mt-2 flex w-full items-center justify-between rounded bg-slate-950/60 px-2 py-1.5 text-left text-[11px] text-slate-400 hover:text-slate-200"
              >
                <span className="truncate font-mono">
                  {JSON.stringify(a.params)}
                </span>
                {isOpen ? (
                  <ChevronUp className="ml-2 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="ml-2 h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              {isOpen && (
                <pre className="mt-2 max-h-48 overflow-auto rounded bg-slate-950 p-2 text-[10px] text-slate-400">
                  {JSON.stringify(a.params, null, 2)}
                  {'\n\n'}fingerprint: {a.fingerprint}
                  {'\n'}approval: {a.id}
                </pre>
              )}

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => decide(a.id, 'approve')}
                  className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {busy ? 'Ejecutando…' : 'Aprobar y ejecutar'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => decide(a.id, 'deny')}
                  className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Rechazar
                </button>
                <span className="ml-auto text-[10px] text-slate-600">{a.id}</span>
              </div>
            </article>
          );
        })}

        {/* ─── Historial ─── */}
        {history.length > 0 && (
          <>
            <h2 className="mt-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Historial reciente
            </h2>
            <div className="overflow-hidden rounded-lg border border-slate-800">
              {history.map((a) => {
                const summary = executionSummary(a);
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center gap-2 border-b border-slate-800/60 bg-slate-900/40 px-3 py-2 text-[11px] last:border-0"
                  >
                    <span className={`font-medium ${STATUS_STYLE[a.status]}`}>
                      {a.status}
                    </span>
                    <span className="text-slate-300">{a.agent}</span>
                    <code className="text-sky-300/80">{a.action}</code>
                    {a.decided_by && (
                      <span className="text-slate-500">por {a.decided_by}</span>
                    )}
                    {a.decided_at && (
                      <span className="text-slate-600">{ageLabel(a.decided_at)}</span>
                    )}
                    {summary && (
                      <span className="ml-auto max-w-[40%] truncate font-mono text-[10px] text-slate-500">
                        → {summary}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
