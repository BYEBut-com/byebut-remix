'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, FileText, AlertTriangle } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface ReportListItem {
  report_id: string;
  topic: string;
  vertical?: string;
  generated_at: string;
  claims_count: number;
  sources_retrieved: number;
}

export default function ReportsIndex() {
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(buildApiUrl('/api/v1/market-reports'));
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { reports: ReportListItem[] };
        if (!cancelled) {
          setReports(data.reports || []);
          setState('ok');
        }
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <header className="mb-10">
        <div className="flex items-center gap-2 text-emerald-400">
          <ShieldCheck className="h-6 w-6" />
          <span className="text-sm font-semibold uppercase tracking-widest">
            ByeBut · Informes verificables
          </span>
        </div>
        <h1 className="mt-3 text-3xl font-bold text-white">
          Cada número, verificable.
        </h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Informes de mercado donde cada afirmación lleva una atestación
          criptográfica (BYEGlyph). No tenés que confiar — podés verificar.
        </p>
      </header>

      {state === 'loading' && (
        <p className="text-zinc-500">Cargando informes…</p>
      )}

      {state === 'error' && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
          <AlertTriangle className="h-5 w-5" />
          No se pudo cargar el índice de informes.
        </div>
      )}

      {state === 'ok' && reports.length === 0 && (
        <p className="text-zinc-500">
          Todavía no hay informes publicados.
        </p>
      )}

      {state === 'ok' && reports.length > 0 && (
        <ul className="space-y-4">
          {reports.map((r) => (
            <li key={r.report_id}>
              <Link
                href={`/reports/${r.report_id}`}
                className="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 transition hover:border-emerald-500/40 hover:bg-zinc-900"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold text-white">
                      {r.topic}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                      {r.vertical && (
                        <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-zinc-400">
                          {r.vertical}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" />
                        {r.claims_count} claims atestiguados
                      </span>
                      <span>{r.sources_retrieved} fuentes</span>
                      <span>
                        {new Date(r.generated_at).toLocaleDateString('es-UY', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                  <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-emerald-400" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
