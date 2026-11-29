'use client';

import { useEffect, useState } from 'react';

import { authenticatedFetch } from '@/lib/api';
import { ingestLocalRustEvidence, type LocalRustSummary } from './localRust';

const statusStyles: Record<string, string> = {
  online: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  gated: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ready: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  offline: 'bg-red-500/15 text-red-300 border-red-500/30',
  default: 'bg-slate-700/50 text-slate-200 border-slate-700',
};

export default function LocalRustPanel() {
  const [summary, setSummary] = useState<LocalRustSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await authenticatedFetch('/api/agent/control-plane', {
          cache: 'no-store',
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload: unknown = await response.json();
        if (!cancelled) {
          setSummary(ingestLocalRustEvidence(payload));
        }
      } catch (fetchError) {
        if (!cancelled) {
          setError(
            fetchError instanceof Error ? fetchError.message : 'No se pudo cargar el control-plane'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="h-full overflow-y-auto bg-[#0B0F19] text-slate-100">
      <div className="p-4 border-b border-slate-800/80 bg-slate-950/60">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-sky-400">Local Rust</div>
            <h2 className="mt-1 text-lg font-semibold text-white">
              Control de evidencia y privacidad
            </h2>
          </div>
          <div
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
              summary?.readOnly
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {summary?.readOnly ? 'Sin ejecución declarada' : 'Ejecución declarada'}
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {loading && !summary && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
            Cargando contrato Local Rust desde el Rust Sidecar…
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-900/60 bg-red-950/30 p-4 text-sm text-red-200">
            No se pudo cargar el panel: {error}
          </div>
        )}

        {summary && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Observado', value: summary.metrics.observed, tone: 'sky' },
                { label: 'Inferido', value: summary.metrics.inferred, tone: 'violet' },
                { label: 'Propuesto', value: summary.metrics.proposed, tone: 'amber' },
                { label: 'Validado', value: summary.metrics.validated, tone: 'emerald' },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                >
                  <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
                    {metric.label}
                  </div>
                  <div className="mt-2 text-2xl font-semibold text-white">{metric.value}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                  Alcance de ingesta
                </div>
                <div className="text-[10px] text-slate-500">
                  Captura: {new Date(summary.observedAt).toLocaleString()}
                </div>
              </div>
              <ul className="space-y-2">
                {summary.notes.map((note) => (
                  <li key={note} className="flex items-start gap-2 text-sm text-slate-200">
                    <span className="mt-1 h-2 w-2 rounded-full bg-sky-400" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="mb-3 text-[11px] uppercase tracking-[0.18em] text-slate-400">
                Conectores y fuentes
              </div>
              <div className="space-y-2">
                {summary.connectors.map((connector) => (
                  <div
                    key={`${connector.id}-${connector.source}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-white">{connector.id}</div>
                      <div className="truncate text-slate-400">{connector.source}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 ${statusStyles[connector.status] ?? statusStyles.default}`}
                      >
                        {connector.status}
                      </span>
                      <span className="text-[9px] uppercase tracking-[0.18em] text-slate-500">
                        {connector.kind}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
