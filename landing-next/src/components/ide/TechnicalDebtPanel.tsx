'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  FileCode2,
  Search,
  ShieldCheck,
  Copy,
  Check,
  Download,
  FileText,
} from 'lucide-react';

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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [allCopied, setAllCopied] = useState(false);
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

  const copyFindingToClipboard = async (finding: AuditFinding) => {
    const evidenceText = finding.evidence
      .map((ev) => `  - \`${ev.path}:${ev.line}\`\n    ${ev.detail}`)
      .join('\n');

    const content = [
      `### [${finding.severity.toUpperCase()}] ${finding.title}`,
      `- **Check**: \`${finding.check}\` (Confianza: ${(finding.confidence * 100).toFixed(0)}%)`,
      finding.producer ? `- **Producer**: \`${finding.producer}\`` : null,
      finding.consumer ? `- **Consumer**: \`${finding.consumer}\`` : null,
      evidenceText ? `\n**Evidencia:**\n${evidenceText}` : null,
      `\n**Recomendación:**\n${finding.recommendation}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(finding.id);
      setTimeout(() => {
        setCopiedId((current) => (current === finding.id ? null : current));
      }, 2000);
    } catch (err) {
      console.error('Error al copiar al portapapeles:', err);
    }
  };

  const generateMarkdownReport = (auditData: AuditResponse): string => {
    const timestamp = new Date().toISOString();
    const header = [
      `# Informe de Deuda Técnica y Auditoría de Integridad`,
      `*Generado:* ${timestamp}`,
      `*Estado del escaneo:* ${auditData.status.toUpperCase()}`,
      ``,
      `## Métricas del Repositorio`,
      `- **Archivos analizados:** ${auditData.scanned_files}`,
      `- **Volumen procesado:** ${(auditData.scanned_bytes / 1_048_576).toFixed(2)} MiB`,
      `- **Archivos grandes excluidos:** ${auditData.skipped_large_files}`,
      `- **Errores de lectura:** ${auditData.scan_errors}`,
      `- **Límite de escaneo alcanzado:** ${auditData.limit_reached ? 'Sí' : 'No'}`,
      `- **Escaneo Gitleaks histórico:** ${auditData.secret_scan.status} (${auditData.secret_scan.reason})`,
      ``,
      `---`,
      ``,
      `## Hallazgos de Deuda Técnica (${auditData.findings.length})`,
      ``,
    ].join('\n');

    if (auditData.findings.length === 0) {
      return header + `*No se encontraron discrepancias en las correlaciones implementadas.*\n`;
    }

    const findingsMd = auditData.findings
      .map((finding, index) => {
        const evidenceLines = finding.evidence
          .map((ev) => `  - \`${ev.path}:${ev.line}\`\n    ${ev.detail}`)
          .join('\n');

        return [
          `### ${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`,
          `- **Check:** \`${finding.check}\``,
          `- **Nivel de Confianza:** ${(finding.confidence * 100).toFixed(0)}%`,
          finding.producer ? `- **Producer:** \`${finding.producer}\`` : null,
          finding.consumer ? `- **Consumer:** \`${finding.consumer}\`` : null,
          evidenceLines ? `\n**Evidencia:**\n${evidenceLines}` : null,
          `\n**Recomendación:**\n${finding.recommendation}`,
          `\n---`,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');

    return `${header}\n${findingsMd}\n`;
  };

  const copyAllMarkdown = async () => {
    if (!audit) return;
    const md = generateMarkdownReport(audit);
    try {
      await navigator.clipboard.writeText(md);
      setAllCopied(true);
      setTimeout(() => setAllCopied(false), 2500);
    } catch (err) {
      console.error('Error al copiar informe Markdown:', err);
    }
  };

  const downloadMarkdownReport = () => {
    if (!audit) return;
    const md = generateMarkdownReport(audit);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `technical-debt-report-${dateStr}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="h-full min-h-screen overflow-y-auto bg-[#0B0F19] text-slate-100 select-text">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 p-3 select-text">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-sky-400">
            Auditoría local
          </div>
          <h1 className="mt-0.5 text-sm font-semibold text-white">Integridad del repositorio</h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Correlación de workflows, scripts y targets; solo lectura.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {audit && audit.findings.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void copyAllMarkdown()}
                className={`inline-flex min-h-8 items-center gap-1.5 border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                  allCopied
                    ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600 hover:bg-slate-700/80 hover:text-white'
                }`}
                title="Copiar todas las tarjetas en formato Markdown"
              >
                {allCopied ? (
                  <>
                    <Check size={13} className="text-emerald-400" aria-hidden="true" />
                    <span>Markdown Copiado</span>
                  </>
                ) : (
                  <>
                    <FileText size={13} aria-hidden="true" />
                    <span>Copiar Todo (MD)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={downloadMarkdownReport}
                className="inline-flex min-h-8 items-center gap-1.5 border border-slate-700 bg-slate-800/70 px-2.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-700/80 hover:text-white cursor-pointer"
                title="Descargar informe completo en archivo .md"
              >
                <Download size={13} aria-hidden="true" />
                <span>Descargar .md</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void runAudit()}
            disabled={loading}
            className="inline-flex min-h-8 items-center gap-1.5 border border-sky-500/40 bg-sky-500/10 px-3 text-[11px] font-medium text-sky-100 transition hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-60 cursor-pointer"
          >
            <Search size={14} aria-hidden="true" />
            {loading ? 'Auditando...' : audit ? 'Repetir' : 'Ejecutar'}
          </button>
        </div>
      </header>

      <div className="space-y-3 p-3 select-text">
        {error && (
          <div
            role="alert"
            className="border border-red-900/70 bg-red-950/40 p-3 text-[11px] text-red-200 select-text"
          >
            No se pudo completar la auditoría: {error}
          </div>
        )}

        {!audit && !loading && !error && (
          <div className="border border-slate-800 bg-slate-900/60 p-3 text-[11px] text-slate-300 select-text">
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
            className="border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300 select-text"
          >
            Escaneando archivos permitidos del workspace...
          </div>
        )}

        {audit && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-y-2 border-y border-slate-800 py-3 text-xs text-slate-400 select-text">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span>{audit.scanned_files} archivos leídos</span>
                <span>{(audit.scanned_bytes / 1_048_576).toFixed(1)} MiB</span>
                <span>{audit.skipped_large_files} archivos grandes excluidos</span>
                <span>{audit.scan_errors} errores de lectura</span>
                {audit.limit_reached && (
                  <span className="text-amber-200">Alcanzó el límite de escaneo</span>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2 border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-400 select-text">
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
              <div className="border border-emerald-800/60 bg-emerald-950/20 p-5 text-sm text-emerald-100 select-text">
                No se encontraron discrepancias en las correlaciones implementadas.
              </div>
            ) : (
              <div className="space-y-3 select-text">
                {audit.findings.map((finding) => (
                  <article
                    key={finding.id}
                    className="group relative border border-slate-800 bg-slate-900/50 p-4 transition-colors hover:border-slate-700 select-text"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`border px-2 py-1 text-xs font-semibold uppercase ${severityStyles[finding.severity] ?? severityStyles.low}`}
                      >
                        {finding.severity}
                      </span>
                      <span className="text-xs text-slate-400">{finding.check}</span>
                      <span className="ml-auto text-xs text-slate-400 mr-8">
                        Confianza {(finding.confidence * 100).toFixed(0)}%
                      </span>

                      {/* Botón de copiar individual */}
                      <button
                        type="button"
                        onClick={() => void copyFindingToClipboard(finding)}
                        className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-all cursor-pointer ${
                          copiedId === finding.id
                            ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-slate-600 hover:bg-slate-700/80 hover:text-white'
                        }`}
                        title={copiedId === finding.id ? '¡Copiado!' : 'Copiar detalle del error'}
                        aria-label="Copiar detalle del error al portapapeles"
                      >
                        {copiedId === finding.id ? (
                          <>
                            <Check size={13} className="text-emerald-400" aria-hidden="true" />
                            <span className="text-[10px] font-medium">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} aria-hidden="true" />
                            <span className="text-[10px] font-medium">Copiar</span>
                          </>
                        )}
                      </button>
                    </div>

                    <h2 className="mt-3 text-base font-semibold text-white select-text pr-16">
                      {finding.title}
                    </h2>
                    {(finding.producer || finding.consumer) && (
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400 select-text">
                        {finding.producer && <span>Producer: {finding.producer}</span>}
                        {finding.consumer && <span>Consumer: {finding.consumer}</span>}
                      </div>
                    )}
                    <div className="mt-3 space-y-2 select-text">
                      {finding.evidence.map((evidence) => (
                        <div
                          key={`${evidence.path}:${evidence.line}`}
                          className="flex items-start gap-2 text-sm select-text"
                        >
                          <FileCode2
                            size={15}
                            className="mt-0.5 shrink-0 text-sky-300"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 select-text">
                            <div className="break-all font-mono text-xs text-sky-100 select-text">
                              {evidence.path}:{evidence.line}
                            </div>
                            <p className="mt-1 text-xs text-slate-400 select-text">
                              {evidence.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 border-t border-slate-800 pt-3 text-sm text-slate-300 select-text">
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
