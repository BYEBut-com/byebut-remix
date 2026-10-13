'use client';

import { useState } from 'react';
import { AlertTriangle, FileCode2, Search, ShieldCheck } from 'lucide-react';

interface AuditEvidence {
  path: string;
  line: number;
  detail: string;
}

interface AuditFinding {
  id: string;
  check: string;
  severity: string;
  confidence: number;
  title: string;
  recommendation: string;
  evidence: AuditEvidence[];
  producer: string | null;
  consumer: string | null;
}

interface AuditResponse {
  status: string;
  scanned_files: number;
  scanned_bytes: number;
  skipped_large_files: number;
  scan_errors: number;
  limit_reached: boolean;
  secret_scan: { status: string; reason: string };
  findings: AuditFinding[];
}

const severityStyles: Record<string, string> = {
  high: 'border-red-500/40 bg-red-500/10 text-red-200',
  medium: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
  low: 'border-sky-500/40 bg-sky-500/10 text-sky-100',
};

export default function TechnicalDebtPanel() {
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rustApiUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

  const runAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      // Conexión directa al Rust Sidecar para IDE interno (sin auth)
      const response = await fetch(`${rustApiUrl}/api/agent/integrity-audit`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setAudit((await response.json()) as AuditResponse);
    } catch (fetchError) {
      setError(
        fetchError instanceof Error ? fetchError.message : 'No se pudo ejecutar la auditoría'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="h-full min-h-screen overflow-y-auto bg-[#0B0F19] text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 p-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-sky-400">
            Auditoría local
          </div>
          <h1 className="mt-0.5 text-sm font-semibold text-white">Integridad del repositorio</h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Correlación de workflows, scripts y targets; solo lectura.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runAudit()}
          disabled={loading}
          className="inline-flex min-h-8 items-center gap-1.5 border border-sky-500/40 bg-sky-500/10 px-3 text-[11px] font-medium text-sky-100 transition hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-60"
        >
          <Search size={14} aria-hidden="true" />
          {loading ? 'Auditando…' : audit ? 'Repetir' : 'Ejecutar'}
        </button>
      </header>

      <div className="space-y-3 p-3">
        {error && (
          <div
            role="alert"
            className="border border-red-900/70 bg-red-950/40 p-3 text-[11px] text-red-200"
          >
            No se pudo completar la auditoría: {error}
          </div>
        )}

        {!audit && !loading && !error && (
          <div className="border border-slate-800 bg-slate-900/60 p-3 text-[11px] text-slate-300">
            <div className="flex items-center gap-2 font-medium text-white">
              <ShieldCheck size={16} className="text-emerald-300" aria-hidden="true" />
              Auditoría bajo demanda
            </div>
            <p className="mt-2 text-slate-400">El escaneo no comienza hasta que lo solicites.</p>
          </div>
        )}

        {loading && (
          <div
            role="status"
            className="border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300"
          >
            Escaneando archivos permitidos del workspace…
          </div>
        )}

        {audit && (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-slate-800 py-3 text-xs text-slate-400">
              <span>{audit.scanned_files} archivos leídos</span>
              <span>{(audit.scanned_bytes / 1_048_576).toFixed(1)} MiB</span>
              <span>{audit.skipped_large_files} archivos grandes excluidos</span>
              <span>{audit.scan_errors} errores de lectura</span>
              {audit.limit_reached && (
                <span className="text-amber-200">Alcanzó el límite de escaneo</span>
              )}
            </div>

            <div className="flex items-start gap-2 border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-400">
              <AlertTriangle
                size={15}
                className="mt-0.5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <span>
                Gitleaks histórico: {audit.secret_scan.status}. {audit.secret_scan.reason}
              </span>
            </div>

            {audit.findings.length === 0 ? (
              <div className="border border-emerald-800/60 bg-emerald-950/20 p-5 text-sm text-emerald-100">
                No se encontraron discrepancias en las correlaciones implementadas.
              </div>
            ) : (
              <div className="space-y-3">
                {audit.findings.map((finding) => (
                  <article key={finding.id} className="border border-slate-800 bg-slate-900/50 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`border px-2 py-1 text-xs font-semibold uppercase ${severityStyles[finding.severity] ?? severityStyles.low}`}
                      >
                        {finding.severity}
                      </span>
                      <span className="text-xs text-slate-400">{finding.check}</span>
                      <span className="ml-auto text-xs text-slate-400">
                        Confianza {(finding.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <h2 className="mt-3 text-base font-semibold text-white">{finding.title}</h2>
                    {(finding.producer || finding.consumer) && (
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                        {finding.producer && <span>Producer: {finding.producer}</span>}
                        {finding.consumer && <span>Consumer: {finding.consumer}</span>}
                      </div>
                    )}
                    <div className="mt-3 space-y-2">
                      {finding.evidence.map((evidence) => (
                        <div
                          key={`${evidence.path}:${evidence.line}`}
                          className="flex items-start gap-2 text-sm"
                        >
                          <FileCode2
                            size={15}
                            className="mt-0.5 shrink-0 text-sky-300"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="break-all font-mono text-xs text-sky-100">
                              {evidence.path}:{evidence.line}
                            </div>
                            <p className="mt-1 text-xs text-slate-400">{evidence.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 border-t border-slate-800 pt-3 text-sm text-slate-300">
                      Recomendación: {finding.recommendation}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
