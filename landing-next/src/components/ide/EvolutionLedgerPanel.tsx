'use client';

/**
 * EvolutionLedgerPanel — cola de gobernanza de auto-mejora.
 *
 * Consume el Evolution Ledger del rust-autonomous-sidecar (:8084) vía el
 * proxy Express /api/v1/subagents/evolution/* (docs/EVOLUTION_LEDGER.md).
 *
 * Flujo: proposed → (Debate = dúo real, caro) → awaiting_approval →
 * decisión humana approve/reject → applied/rollback. El panel NUNCA
 * aplica cambios: "Mark applied" es solo la marca de ledger; la mutación
 * real pasa por PatchAgent/manual.
 */

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface Proposal {
  id: string;
  kind: string;
  title: string;
  rationale: string;
  evidence: string[];
  proposed_by: string;
  status: string;
  debate?: { final_verdict?: string; duo_task_id?: string; trace_path?: string } | null;
  decision?: { decision?: string; note?: string; actor?: string; at?: string } | null;
  applied_at?: string | null;
  compute_ms: number;
  created_at: string;
  updated_at: string;
}

interface LedgerStatus {
  total: number;
  by_status: Record<string, number>;
  by_kind: Record<string, number>;
  total_compute_ms: number;
  disabled?: boolean;
  governance?: string;
}

const STATUS_FILTERS = [
  { key: 'awaiting_approval', label: 'Esperando aprobación' },
  { key: 'proposed', label: 'Propuestas' },
  { key: 'approved', label: 'Aprobadas' },
  { key: 'applied', label: 'Aplicadas' },
  { key: 'rejected', label: 'Rechazadas' },
  { key: '', label: 'Todas' },
] as const;

const STATUS_STYLE: Record<string, string> = {
  proposed: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  debating: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  awaiting_approval: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  applied: 'bg-emerald-600/20 text-emerald-200 border-emerald-500/40',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  rolled_back: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

const VERDICT_STYLE: Record<string, string> = {
  approve: 'text-emerald-300',
  reject: 'text-rose-300',
  revise_exhausted: 'text-amber-300',
  not_converged: 'text-amber-300',
  inconclusive: 'text-slate-400',
};

function Badge({ text, className }: { text: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${className ?? 'bg-slate-700/40 text-slate-300 border-slate-600/40'}`}
    >
      {text}
    </span>
  );
}

export function EvolutionLedgerPanel() {
  const [status, setStatus] = useState<LedgerStatus | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [filter, setFilter] = useState<string>('awaiting_approval');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async (statusFilter: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [stRes, prRes] = await Promise.all([
        authenticatedFetch('/api/v1/subagents/evolution/status'),
        authenticatedFetch(`/api/v1/subagents/evolution/proposals${qs}`),
      ]);
      if (stRes.ok) setStatus(await stRes.json());
      if (prRes.ok) {
        const data = await prRes.json();
        setProposals(data.proposals ?? []);
      } else {
        const data = await prRes.json().catch(() => ({}));
        setError(data.error ?? `HTTP ${prRes.status}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'EVO_LEDGER_UNAVAILABLE');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  const decide = useCallback(
    async (id: string, decision: string) => {
      setBusyId(id);
      setError(null);
      try {
        const res = await authenticatedFetch(
          `/api/v1/subagents/evolution/proposals/${encodeURIComponent(id)}/decision`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ decision, actor: 'ide-user' }),
          }
        );
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error ?? `HTTP ${res.status}`);
        }
        await load(filter);
      } finally {
        setBusyId(null);
      }
    },
    [filter, load]
  );

  const debate = useCallback(
    async (id: string) => {
      // El debate corre un dúo real (N agentes × rondas LLM) — confirmar.
      if (!window.confirm('El debate ejecuta agentes reales (duo proposer↔verifier). ¿Continuar?'))
        return;
      setBusyId(id);
      setError(null);
      try {
        const res = await authenticatedFetch(
          `/api/v1/subagents/evolution/proposals/${encodeURIComponent(id)}/debate`,
          { method: 'POST' }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success === false) {
          setError(data.error ?? data.hint ?? `HTTP ${res.status}`);
        }
        await load(filter);
      } finally {
        setBusyId(null);
      }
    },
    [filter, load]
  );

  const awaiting = status?.by_status?.awaiting_approval ?? 0;

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto bg-[#0B0F19] p-3 text-xs text-slate-300">
      {/* Header de estado */}
      <div className="rounded-lg border border-slate-700/60 bg-slate-900/50 p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-slate-100">Evolution Ledger</h2>
          <button
            onClick={() => void load(filter)}
            className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Refrescar
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
          <Badge text={`${status?.total ?? 0} total`} />
          <Badge text={`${awaiting} esperando`} className={STATUS_STYLE.awaiting_approval} />
          <Badge text={`${((status?.total_compute_ms ?? 0) / 1000).toFixed(1)}s cómputo`} />
          {status?.disabled && (
            <Badge text="DESHABILITADO (BYEBUT_EVOLUTION=off)" className={STATUS_STYLE.rejected} />
          )}
        </div>
        {status?.governance && (
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">{status.governance}</p>
        )}
      </div>

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-1">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-md px-2 py-1 text-[11px] transition-colors ${
              filter === f.key
                ? 'bg-cyan-600/80 text-white'
                : 'bg-slate-800/70 text-slate-400 hover:bg-slate-700/70 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-300">
          {error}
        </div>
      )}

      {/* Lista de propuestas */}
      {loading ? (
        <p className="py-6 text-center text-slate-500">Cargando ledger…</p>
      ) : proposals.length === 0 ? (
        <p className="py-6 text-center text-slate-500">
          Sin propuestas{filter ? ` en estado "${filter}"` : ''}. El feed automático las crea cuando
          corre ImprovementDiscoveryAgent.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {proposals.map((p) => (
            <li key={p.id} className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-200" title={p.title}>
                    {p.title}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {p.kind} · por {p.proposed_by} · {new Date(p.created_at).toLocaleDateString()}
                    {p.compute_ms > 0 && ` · ${(p.compute_ms / 1000).toFixed(1)}s debate`}
                  </p>
                </div>
                <Badge text={p.status.replace('_', ' ')} className={STATUS_STYLE[p.status]} />
              </div>

              {p.rationale && (
                <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">{p.rationale}</p>
              )}

              {p.debate?.final_verdict && (
                <p
                  className={`mt-1 text-[10px] ${VERDICT_STYLE[p.debate.final_verdict] ?? 'text-slate-400'}`}
                >
                  Veredicto dúo: {p.debate.final_verdict}
                  {p.debate.trace_path ? ` · ${p.debate.trace_path}` : ''}
                </p>
              )}
              {p.decision && (
                <p className="mt-1 text-[10px] text-slate-500">
                  Decisión: {p.decision.decision} por {p.decision.actor}
                  {p.decision.note ? ` — ${p.decision.note}` : ''}
                </p>
              )}

              {/* Acciones según estado */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {p.status === 'proposed' && (
                  <button
                    onClick={() => void debate(p.id)}
                    disabled={busyId === p.id}
                    className="rounded-md bg-violet-600/80 px-2 py-1 text-[11px] font-medium text-white hover:bg-violet-500 disabled:opacity-40"
                  >
                    {busyId === p.id ? 'Debatiendo…' : 'Debatir (duo)'}
                  </button>
                )}
                {p.status === 'awaiting_approval' && (
                  <>
                    <button
                      onClick={() => void decide(p.id, 'approve')}
                      disabled={busyId === p.id}
                      className="rounded-md bg-emerald-600/80 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={() => void decide(p.id, 'reject')}
                      disabled={busyId === p.id}
                      className="rounded-md bg-rose-600/70 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-500 disabled:opacity-40"
                    >
                      Rechazar
                    </button>
                  </>
                )}
                {p.status === 'approved' && (
                  <button
                    onClick={() => void decide(p.id, 'applied')}
                    disabled={busyId === p.id}
                    className="rounded-md bg-emerald-700/80 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
                    title="Marca el ledger — la mutación real se hace por PatchAgent/manual"
                  >
                    Marcar aplicada
                  </button>
                )}
                {p.status === 'applied' && (
                  <button
                    onClick={() => void decide(p.id, 'rollback')}
                    disabled={busyId === p.id}
                    className="rounded-md bg-slate-600/80 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-500 disabled:opacity-40"
                  >
                    Rollback
                  </button>
                )}
                <button
                  onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}
                  className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  {expandedId === p.id ? 'Ocultar' : 'Detalle'}
                </button>
              </div>

              {expandedId === p.id && (
                <div className="mt-2 rounded-md border border-slate-800 bg-slate-950/60 p-2 text-[10px] text-slate-400">
                  <p className="mb-1 font-mono text-slate-500">id: {p.id}</p>
                  {p.evidence.length > 0 && (
                    <ul className="list-inside list-disc space-y-0.5">
                      {p.evidence.slice(0, 15).map((e, i) => (
                        <li key={i} className="break-all">
                          {e}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default EvolutionLedgerPanel;
