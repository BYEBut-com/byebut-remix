'use client';

import { useCallback, useEffect, useState } from 'react';

export type TicketState =
  | 'queued'
  | 'gated'
  | 'context_packed'
  | 'dispatched'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'escalated'
  | 'halted';

export interface TicketSummary {
  id: string;
  source: string;
  domain: string;
  state: TicketState;
  attempt: number;
  max_attempts: number;
  context_hash?: string | null;
  write_paths?: string[];
  updated_at?: number;
}

const STATE_BADGE: Record<TicketState, string> = {
  queued: 'bg-slate-700/60 text-slate-200',
  gated: 'bg-sky-900/60 text-sky-200',
  context_packed: 'bg-indigo-900/60 text-indigo-200',
  dispatched: 'bg-amber-900/60 text-amber-200',
  verifying: 'bg-purple-900/60 text-purple-200',
  completed: 'bg-emerald-900/60 text-emerald-200',
  failed: 'bg-rose-900/60 text-rose-200',
  escalated: 'bg-orange-900/70 text-orange-100',
  halted: 'bg-red-950 text-red-200',
};

export function HarnessTicketsPanel() {
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/subagents/tickets', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        setTickets([]);
        setError(
          res.status === 404
            ? 'Endpoint /api/v1/subagents/tickets aún no montado en el servidor.'
            : `No se pudieron leer los tickets (HTTP ${res.status}).`
        );
        return;
      }
      const data = await res.json();
      setTickets(Array.isArray(data?.tickets) ? data.tickets : []);
    } catch {
      setTickets([]);
      setError('Sin conexión con la API interna de tickets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleApprove = async (id: string) => {
    setApprovingId(id);
    try {
      const res = await fetch(`/api/v1/subagents/tickets/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (res.ok) {
        await loadTickets();
      } else {
        setError(`No se pudo aprobar ${id} (HTTP ${res.status}).`);
      }
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0B0F19] p-4 text-slate-100">
      <header className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Harness Kernel — Tickets (FSM)</h2>
          <p className="text-xs text-slate-400">
            Router/Workers deterministas · sin LLM en el loop de control
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTickets()}
          className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
        >
          Actualizar
        </button>
      </header>

      {loading && <p className="text-xs text-slate-400">Cargando tickets…</p>}
      {!loading && error && (
        <p className="rounded-md border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
          {error}
        </p>
      )}
      {!loading && !error && tickets.length === 0 && (
        <p className="text-xs text-slate-400">Sin tickets activos en la cola.</p>
      )}

      {!loading && tickets.length > 0 && (
        <ul className="space-y-2">
          {tickets.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-200">{t.id}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${STATE_BADGE[t.state]}`}
                  >
                    {t.state}
                  </span>
                  <span className="text-[11px] text-slate-400">{t.domain}</span>
                </div>
                <p className="truncate text-[11px] text-slate-400">
                  {t.source} · intento {t.attempt}/{t.max_attempts}
                  {t.context_hash ? ` · hash ${t.context_hash.slice(0, 10)}` : ''}
                </p>
              </div>

              {t.state === 'escalated' && (
                <button
                  type="button"
                  disabled={approvingId === t.id}
                  onClick={() => void handleApprove(t.id)}
                  className="rounded-md bg-orange-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-orange-500 disabled:opacity-50"
                >
                  {approvingId === t.id ? 'Aprobando…' : 'Aprobar'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
