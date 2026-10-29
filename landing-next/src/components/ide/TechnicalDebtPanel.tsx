'use client';

import { useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  AlertTriangle,
  FileCode2,
  Search,
  ShieldCheck,
  Copy,
  Check,
  Download,
  FileText,
  Zap,
  Wrench,
  Sparkles,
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

interface DianaDebtItem {
  id: string;
  debt_type: string;
  file_path: string;
  line_number: number;
  line_content: string;
  snippet: string;
  message: string;
  language: string;
}

interface DianaPrioritizedDebt {
  classified: {
    item: DianaDebtItem;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    category: string;
    confidence: number;
    rationale: string;
    is_critical_path: boolean;
  };
  business_value_score: number;
  effort_hours: number;
  roi_ratio: number;
  domain_name: string;
  priority_rank: number;
}

interface DianaPatch {
  patch_id: string;
  debt_id: string;
  file_path: string;
  line_number: number;
  strategy: string;
  original_content: string;
  patched_content: string;
  unified_diff: string;
  description: string;
  rollback_hash: string;
  can_auto_apply: boolean;
}

interface DianaReport {
  engine_version: string;
  timestamp: string;
  summary: {
    total_items: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    security_count: number;
    crash_risk_count: number;
    performance_count: number;
    maintainability_count: number;
    architecture_count: number;
    overall_debt_score: number;
    total_remediation_hours: number;
    business_hours_at_risk: number;
  };
  top_priorities: DianaPrioritizedDebt[];
  total_scanned_items: number;
  available_auto_patches: number;
  auto_patches: DianaPatch[];
}

const severityStyles: Record<string, string> = {
  critical: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  high: 'border-red-500/40 bg-red-500/10 text-red-200',
  medium: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
  low: 'border-sky-500/40 bg-sky-500/10 text-sky-100',
};

export default function TechnicalDebtPanel() {
  const [activeTab, setActiveTab] = useState<'diana' | 'audit'>('diana');
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [allCopied, setAllCopied] = useState(false);

  // DIANA state
  const [dianaReport, setDianaReport] = useState<DianaReport | null>(null);
  const [dianaLoading, setDianaLoading] = useState(false);
  const [selectedPatch, setSelectedPatch] = useState<DianaPatch | null>(null);

  const runAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/agent/integrity-audit', {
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

  const runDianaScan = async () => {
    setDianaLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/predictions/diana/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: '.' }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as DianaReport;
      setDianaReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al conectar con DIANA Engine');
    } finally {
      setDianaLoading(false);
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

  const copyPatchToClipboard = async (patch: DianaPatch) => {
    try {
      await navigator.clipboard.writeText(patch.unified_diff);
      setCopiedId(patch.patch_id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Error al copiar patch:', err);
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
          `- **Confianza:** ${(finding.confidence * 100).toFixed(0)}%`,
          finding.producer ? `- **Producer:** \`${finding.producer}\`` : null,
          finding.consumer ? `- **Consumer:** \`${finding.consumer}\`` : null,
          evidenceLines ? `\n**Evidencia:**\n${evidenceLines}` : null,
          `\n**Recomendación:**\n${finding.recommendation}`,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n---\n\n');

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
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-[0.18em] text-sky-400 font-semibold">
              DIANA & Deuda Técnica
            </span>
            <span className="rounded bg-sky-500/20 px-1.5 py-0.2 text-[9px] font-medium text-sky-300">
              AI Powered
            </span>
          </div>
          <h1 className="mt-0.5 text-sm font-semibold text-white">
            {activeTab === 'diana'
              ? 'DIANA — Debt Intelligence & Remediation'
              : 'Auditoría de Integridad'}
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {activeTab === 'diana'
              ? 'Escaneo AST, clasificación contextual por ML y generación autónoma de parches.'
              : 'Correlación de workflows, scripts y targets; solo lectura.'}
          </p>
        </div>

        {/* Tab Switcher & Action Buttons */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-slate-800 bg-slate-900/80 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveTab('diana')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition cursor-pointer ${
                activeTab === 'diana'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles size={12} className="text-sky-400" />
              DIANA Engine
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck size={12} className="text-emerald-400" />
              Auditoría Local
            </button>
          </div>

          {activeTab === 'diana' ? (
            <button
              type="button"
              onClick={() => void runDianaScan()}
              disabled={dianaLoading}
              className="inline-flex min-h-8 items-center gap-1.5 border border-sky-500/40 bg-sky-500/10 px-3 text-[11px] font-medium text-sky-100 transition hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-60 cursor-pointer"
            >
              <Zap size={13} className="text-amber-400" aria-hidden="true" />
              {dianaLoading
                ? 'Escaneando AST...'
                : dianaReport
                  ? 'Re-analizar DIANA'
                  : 'Escanear con DIANA'}
            </button>
          ) : (
            <>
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
                  >
                    {allCopied ? <Check size={13} /> : <FileText size={13} />}
                    <span>{allCopied ? 'Copiado' : 'Copiar Todo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={downloadMarkdownReport}
                    className="inline-flex min-h-8 items-center gap-1.5 border border-slate-700 bg-slate-800/70 px-2.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-700/80 hover:text-white cursor-pointer"
                  >
                    <Download size={13} />
                    <span>.md</span>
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
            </>
          )}
        </div>
      </header>

      <div className="space-y-3 p-3 select-text">
        {error && (
          <div
            role="alert"
            className="border border-red-900/70 bg-red-950/40 p-3 text-[11px] text-red-200 select-text"
          >
            Error: {error}
          </div>
        )}

        {/* DIANA TAB CONTENT */}
        {activeTab === 'diana' && (
          <>
            {!dianaReport && !dianaLoading && !error && (
              <div className="border border-slate-800 bg-slate-900/60 p-4 text-[12px] text-slate-300">
                <div className="flex items-center gap-2 font-medium text-white">
                  <Sparkles size={16} className="text-sky-400" />
                  DIANA Core Engine Listo
                </div>
                <p className="mt-2 text-slate-400">
                  Escanea el repositorio para extraer de forma semántica TODO/FIXME/XXX, detectar
                  anti-patrones (unwraps inseguros, sync I/O, type bypasses) y generar parches
                  automáticos con rollback seguro.
                </p>
                <button
                  type="button"
                  onClick={() => void runDianaScan()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  <Zap size={14} className="text-amber-400" />
                  Comenzar Escaneo de Deuda Técnica
                </button>
              </div>
            )}

            {dianaLoading && (
              <div className="border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
                  <span>DIANA analizando AST y dependencias en el workspace...</span>
                </div>
              </div>
            )}

            {dianaReport && (
              <div className="space-y-4">
                {/* Metric Summary Cards */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Total Deuda</div>
                    <div className="mt-1 text-lg font-bold text-white">
                      {dianaReport.total_scanned_items}
                    </div>
                    <div className="text-[10px] text-slate-500">ítems detectados</div>
                  </div>

                  <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Score de Deuda</div>
                    <div className="mt-1 text-lg font-bold text-amber-300">
                      {dianaReport.summary.overall_debt_score.toFixed(1)} / 100
                    </div>
                    <div className="text-[10px] text-slate-500">índice compuesto</div>
                  </div>

                  <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Horas en Riesgo</div>
                    <div className="mt-1 text-lg font-bold text-rose-300">
                      {dianaReport.summary.business_hours_at_risk.toFixed(1)} h
                    </div>
                    <div className="text-[10px] text-slate-500">impacto potencial</div>
                  </div>

                  <div className="rounded border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Auto-Parches</div>
                    <div className="mt-1 text-lg font-bold text-emerald-300">
                      {dianaReport.available_auto_patches}
                    </div>
                    <div className="text-[10px] text-slate-500">1-click aplicables</div>
                  </div>
                </div>

                {/* Priority Breakdown Badges */}
                <div className="flex flex-wrap items-center gap-2 border-y border-slate-800/80 py-2 text-xs">
                  <span className="text-slate-400">Severidad:</span>
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 font-medium text-rose-300">
                    {dianaReport.summary.critical_count} Críticos
                  </span>
                  <span className="rounded bg-red-500/20 px-2 py-0.5 font-medium text-red-300">
                    {dianaReport.summary.high_count} Altos
                  </span>
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 font-medium text-amber-300">
                    {dianaReport.summary.medium_count} Medios
                  </span>
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 font-medium text-sky-300">
                    {dianaReport.summary.low_count} Bajos
                  </span>
                </div>

                {/* Selected Patch Diff Modal / Expansion */}
                {selectedPatch && (
                  <div className="rounded border border-sky-500/50 bg-slate-950 p-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-2">
                        <Wrench size={14} className="text-sky-400" />
                        <span className="text-xs font-semibold text-white">
                          Parche Auto-Generado: {selectedPatch.description}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPatch(null)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Cerrar
                      </button>
                    </div>
                    <div className="mt-2 text-[11px] text-slate-400">
                      Archivo:{' '}
                      <code className="text-sky-200">
                        {selectedPatch.file_path}:{selectedPatch.line_number}
                      </code>{' '}
                      | Rollback:{' '}
                      <code className="text-slate-500">
                        {selectedPatch.rollback_hash.slice(0, 16)}...
                      </code>
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-2 font-mono text-xs text-emerald-300">
                      {selectedPatch.unified_diff}
                    </pre>
                    <div className="mt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => copyPatchToClipboard(selectedPatch)}
                        className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                      >
                        {copiedId === selectedPatch.patch_id ? (
                          <Check size={12} className="text-emerald-400" />
                        ) : (
                          <Copy size={12} />
                        )}
                        {copiedId === selectedPatch.patch_id ? 'Diff Copiado' : 'Copiar Diff'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Prioritized Debt Items List */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Prioridades de Deuda Técnica (Ranking de Negocio)
                  </div>
                  {dianaReport.top_priorities.map((item) => {
                    const sevLower = item.classified.severity.toLowerCase();
                    const patch = dianaReport.auto_patches.find(
                      (p) => p.debt_id === item.classified.item.id
                    );

                    return (
                      <article
                        key={item.classified.item.id}
                        className="rounded border border-slate-800/80 bg-slate-900/40 p-3 hover:border-slate-700"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                            #{item.priority_rank}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              severityStyles[sevLower] || severityStyles.low
                            }`}
                          >
                            {item.classified.severity}
                          </span>
                          <span className="rounded bg-sky-950/60 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                            {item.domain_name}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Cat: {item.classified.category}
                          </span>
                          <span className="ml-auto text-xs font-semibold text-amber-300">
                            Impacto: {item.business_value_score.toFixed(1)} / 100
                          </span>
                        </div>

                        <div className="mt-2 text-xs font-semibold text-white">
                          {item.classified.item.message}
                        </div>

                        <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-slate-400">
                          <FileCode2 size={12} className="text-sky-400" />
                          <span>
                            {item.classified.item.file_path}:{item.classified.item.line_number}
                          </span>
                        </div>

                        <pre className="mt-2 overflow-x-auto rounded bg-slate-950/70 p-2 font-mono text-[11px] text-slate-300">
                          {item.classified.item.line_content}
                        </pre>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 pt-2 text-[11px] text-slate-400">
                          <span>
                            Esfuerzo est.: {item.effort_hours}h | ROI: {item.roi_ratio.toFixed(1)}x
                          </span>

                          {patch && (
                            <button
                              type="button"
                              onClick={() => setSelectedPatch(patch)}
                              className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 font-medium text-sky-200 hover:bg-sky-500/30"
                            >
                              <Wrench size={11} />
                              Ver Parche ({patch.strategy})
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* AUDIT TAB CONTENT (Original view preserved) */}
        {activeTab === 'audit' && (
          <>
            {!audit && !loading && !error && (
              <div className="border border-slate-800 bg-slate-900/60 p-3 text-[11px] text-slate-300 select-text">
                <div className="flex items-center gap-2 font-medium text-white">
                  <ShieldCheck size={16} className="text-emerald-300" aria-hidden="true" />
                  Auditoría bajo demanda
                </div>
                <p className="mt-2 text-slate-400">
                  El escaneo no comienza hasta que lo solicites.
                </p>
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

                          <button
                            type="button"
                            onClick={() => void copyFindingToClipboard(finding)}
                            className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-all cursor-pointer ${
                              copiedId === finding.id
                                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-slate-600 hover:bg-slate-700/80 hover:text-white'
                            }`}
                            title={
                              copiedId === finding.id ? '¡Copiado!' : 'Copiar detalle del error'
                            }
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
          </>
        )}
      </div>
    </section>
  );
}
