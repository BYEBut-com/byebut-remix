'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface RepairApproval {
  id: string;
  agent: string;
  action: string;
  risk: string;
  status: string;
  task_id?: string | null;
  requested_at?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function formatDate(value?: string): string {
  if (!value) return 'Hora no disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Hora no disponible';
  return new Intl.DateTimeFormat('es-UY', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function ApprovalQueuePanel() {
  const [approvals, setApprovals] = useState<RepairApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await authenticatedFetch(
        '/api/v1/autonomous-rust/repair-approvals?status=pending'
      );
      if (!response.ok)
        throw new Error(`No se pudieron cargar las aprobaciones (${response.status})`);
      const payload: unknown = await response.json();
      const root = asRecord(payload);
      const rows = Array.isArray(root?.approvals)
        ? root.approvals.filter((value): value is RepairApproval => {
            const item = asRecord(value);
            return (
              typeof item?.id === 'string' &&
              typeof item.agent === 'string' &&
              typeof item.action === 'string' &&
              typeof item.risk === 'string' &&
              typeof item.status === 'string'
            );
          })
        : [];
      setApprovals(rows.filter((approval) => approval.status === 'pending'));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las aprobaciones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(interval);
  }, [refresh]);

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setActingOn(id);
    setError(null);
    try {
      const response = await authenticatedFetch(
        `/api/v1/autonomous-rust/repair-approvals/${encodeURIComponent(id)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(
          payload?.error ||
            `No se pudo ${decision === 'approve' ? 'aprobar' : 'rechazar'} la acción`
        );
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo registrar la decisión');
    } finally {
      setActingOn(null);
    }
  };

  return (
    <section className="rounded-xl border border-white/10 bg-[#111827] p-5 text-zinc-100">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">Acciones que requieren aprobación</h3>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-sm text-amber-200">
          {approvals.length} pendientes
        </span>
      </div>

      {error ? <p className="mb-3 text-sm text-rose-300">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-zinc-400">Cargando aprobaciones…</p>
      ) : approvals.length === 0 ? (
        <p className="rounded-lg border border-white/10 bg-zinc-950/40 p-4 text-sm text-zinc-400">
          No hay acciones pendientes de aprobación.
        </p>
      ) : (
        <div className="space-y-3">
          {approvals.map((approval) => (
            <article
              key={approval.id}
              className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{approval.action}</p>
                  <p className="mt-1 text-xs text-zinc-400">Agente: {approval.agent}</p>
                  {approval.task_id ? (
                    <p className="mt-1 break-all text-xs text-zinc-500">
                      Tarea: {approval.task_id}
                    </p>
                  ) : null}
                </div>
                <div className="text-right text-xs text-zinc-400">
                  <p>Riesgo: {approval.risk}</p>
                  <p className="mt-1">Solicitada: {formatDate(approval.requested_at)}</p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => void decide(approval.id, 'approve')}
                  disabled={actingOn !== null}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {actingOn === approval.id ? 'Procesando…' : 'Aprobar y ejecutar'}
                </button>
                <button
                  type="button"
                  onClick={() => void decide(approval.id, 'deny')}
                  disabled={actingOn !== null}
                  className="rounded-lg border border-rose-400/30 px-3 py-2 text-sm font-medium text-rose-200 hover:bg-rose-400/10 disabled:opacity-50"
                >
                  Rechazar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
