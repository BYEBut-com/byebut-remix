'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, FileText, ExternalLink, Copy, Check, AlertTriangle } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface ReportClaim {
  n: number;
  text: string;
  provider: string;
  category?: string;
  source_url?: string;
  retrieval_date?: string;
  glyph: string;
  glyph_id: string;
}

interface MarketReport {
  report_id: string;
  topic: string;
  generated_at: string;
  sources_retrieved: number;
  claims_count: number;
  claims: ReportClaim[];
  summary?: string;
  vertical?: string;
}

export default function ReportView({ reportId }: { reportId: string }) {
  const [report, setReport] = useState<MarketReport | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(buildApiUrl(`/api/v1/market-reports/${encodeURIComponent(reportId)}`));
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as MarketReport;
        if (!cancelled) {
          setReport(data);
          setState('ok');
        }
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  };

  return (
    <div className="min-h-screen bg-[#070d18] text-white">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex items-center gap-2 mb-8">
          <ShieldCheck className="w-5 h-5 text-[#00e599]" />
          <span className="text-xs font-bold tracking-widest uppercase text-[#00e599]">
            BYEGlyph · Informe verificable
          </span>
        </div>

        {state === 'loading' && (
          <p className="text-[#94a3b8] text-sm py-16 text-center">Cargando informe…</p>
        )}

        {state === 'error' && (
          <div className="text-center py-16">
            <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-4" />
            <h1 className="text-xl font-bold mb-2">Informe no encontrado</h1>
            <p className="text-sm text-[#94a3b8]">
              El reporte no existe o expiró (retención: 90 días).
            </p>
          </div>
        )}

        {state === 'ok' && report && (
          <>
            <div className="mb-8">
              <h1 className="text-2xl font-bold mb-2">{report.topic}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#94a3b8]">
                <span className="flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" />
                  {report.claims_count} claims atestiguados
                </span>
                <span>{report.sources_retrieved} fuentes consultadas</span>
                {report.vertical && (
                  <span className="rounded-full border border-[#1b859d]/50 px-2 py-0.5 text-[#7dd3fc]">
                    {report.vertical}
                  </span>
                )}
                <span>{new Date(report.generated_at).toLocaleString('es-UY')}</span>
                <button
                  onClick={copyLink}
                  className="flex items-center gap-1 text-[#7dd3fc] hover:text-white transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar link'}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#1b859d]/30 bg-[#0d1c2d]/60 p-4 mb-6 text-xs text-[#94a3b8] leading-relaxed">
              Cada afirmación fue devuelta por una fuente pública de investigación y lleva una
              atestación <strong className="text-[#00e599]">BYEGlyph</strong> con firma Ed25519,
              fuente, fecha de observación e hash del payload. Tocá «verificar» para comprobarla
              sin confiar en este documento.
            </div>

            {report.summary && (
              <div className="rounded-xl border border-zinc-800 bg-[#081524] p-5 mb-6">
                <h2 className="text-xs font-bold tracking-widest uppercase text-zinc-500 mb-3">
                  Resumen de evidencia
                </h2>
                <pre className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed font-sans">
                  {report.summary}
                </pre>
              </div>
            )}

            <div className="space-y-3">
              {report.claims.map((c) => (
                <div
                  key={c.glyph_id}
                  className="rounded-xl border border-zinc-800 bg-[#0d1c2d]/50 p-4 flex gap-4"
                >
                  <span className="text-zinc-600 font-mono text-sm w-6 shrink-0 pt-0.5">
                    {c.n}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-zinc-200 leading-relaxed">{c.text}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                      <span className="font-semibold text-zinc-400">{c.provider}</span>
                      {c.retrieval_date && (
                        <span>observado {new Date(c.retrieval_date).toLocaleString('es-UY')}</span>
                      )}
                      {c.source_url && (
                        <a
                          href={c.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#7dd3fc] hover:underline inline-flex items-center gap-0.5"
                        >
                          fuente <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/g/${encodeURIComponent(c.glyph)}`}
                    className="shrink-0 self-start rounded-md border border-[#00e599]/40 bg-[#00e599]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#00e599] hover:bg-[#00e599]/20 transition"
                  >
                    verificar ↗
                  </Link>
                </div>
              ))}
            </div>

            <p className="mt-10 text-center text-[10px] text-zinc-600">
              BYEGlyph · evidencia verificable · ByeBut —{' '}
              <Link href="/" className="hover:text-zinc-400">
                byebut.com
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
