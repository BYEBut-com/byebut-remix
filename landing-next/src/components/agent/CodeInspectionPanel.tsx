'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\agent\CodeInspectionPanel.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import { useState, useCallback } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

type Severity = 'error' | 'warning' | 'info';
type Category = 'Security' | 'Performance' | 'BugRisk' | 'SEO' | 'Accessibility' | 'CodeQuality';

interface InspectionFinding {
  id: string;
  file_path: string;
  line_start: number;
  line_end: number;
  severity: Severity;
  category: Category;
  title: string;
  description: string;
  original_code: string;
  suggested_fix: string | null;
  confidence: number;
}

interface InspectionSummary {
  critical_count: number;
  warning_count: number;
  info_count: number;
  security_score: number;
  performance_score: number;
  seo_score: number;
}

interface InspectionReport {
  report_id: string;
  files_analyzed: number;
  total_findings: number;
  findings: InspectionFinding[];
  summary: InspectionSummary;
  latency_us: number;
}

interface CodeInspectionPanelProps {
  report: InspectionReport | null;
  isLoading: boolean;
  onApplyFix: (finding: InspectionFinding) => void;
  onApplyAll: (findings: InspectionFinding[]) => void;
  onClose: () => void;
  appliedFixes: Set<string>;
  isKillSwitchActive?: boolean;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SEVERITY_CONFIG: Record<
  Severity,
  { color: string; bg: string; border: string; icon: string }
> = {
  error: { color: '#EF4444', bg: '#DC262615', border: '#DC262640', icon: '🔴' },
  warning: { color: '#F59E0B', bg: '#F59E0B15', border: '#F59E0B40', icon: '🟡' },
  info: { color: '#3B82F6', bg: '#3B82F615', border: '#3B82F640', icon: '🔵' },
} as const;

const CATEGORY_CONFIG: Record<Category, { icon: string; label: string }> = {
  Security: { icon: '🔒', label: 'Seguridad' },
  Performance: { icon: '⚡', label: 'Rendimiento' },
  BugRisk: { icon: '🐛', label: 'Riesgo de Bug' },
  SEO: { icon: '🔍', label: 'SEO' },
  Accessibility: { icon: '♿', label: 'Accesibilidad' },
  CodeQuality: { icon: '✨', label: 'Calidad de Código' },
} as const;

// ─── Score Ring ────────────────────────────────────────────────────────────────

function ScoreRing({ label, score, color }: { label: string; score: number; color: string }) {
  const circumference = 2 * Math.PI * 28;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-16 h-16">
        <svg className="w-16 h-16 transform -rotate-90" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="28" fill="none" stroke="#21262D" strokeWidth="4" />
          <circle
            cx="32"
            cy="32"
            r="28"
            fill="none"
            stroke={color}
            strokeWidth="4"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center text-xs font-bold"
          style={{ color }}
        >
          {Math.round(score)}
        </span>
      </div>
      <span className="text-[10px] text-slate-500">{label}</span>
    </div>
  );
}

// ─── Finding Card ─────────────────────────────────────────────────────────────

function FindingCard({
  finding,
  onApplyFix,
  isApplied,
  isKillSwitchActive = false,
}: {
  finding: InspectionFinding;
  onApplyFix: (f: InspectionFinding) => void;
  isApplied: boolean;
  isKillSwitchActive?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const severity = SEVERITY_CONFIG[finding.severity] ?? SEVERITY_CONFIG.info;
  const category = CATEGORY_CONFIG[finding.category] ?? { icon: '📋', label: finding.category };

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-200"
      style={{
        background: '#161B22',
        border: `1px solid ${isApplied ? '#10B98140' : '#30363D'}`,
        opacity: isApplied ? 0.6 : 1,
      }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        <span
          className="flex-shrink-0 w-6 h-6 rounded-md flex items-center justify-center text-[10px]"
          style={{ background: severity.bg, border: `1px solid ${severity.border}` }}
        >
          {severity.icon}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm text-white font-medium truncate">{finding.title}</span>
            <span
              className="flex-shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono"
              style={{ background: '#21262D', color: '#8B949E' }}
            >
              {category.icon} {category.label}
            </span>
          </div>
          <p className="text-xs text-slate-400 truncate mt-0.5">{finding.description}</p>
          <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-500 font-mono">
            <span>
              {finding.file_path}:{finding.line_start}
            </span>
            <span>·</span>
            <span>{Math.round(finding.confidence * 100)}% confianza</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {finding.suggested_fix && !isApplied && (
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                isKillSwitchActive
                  ? 'text-rose-400 bg-rose-950/40 border border-rose-800/40'
                  : 'text-emerald-400 bg-emerald-950/40 border border-emerald-800/40'
              }`}
            >
              {isKillSwitchActive ? '🔒 Bloqueado' : '✨ Fix disponible'}
            </span>
          )}
          <span className="text-slate-500 text-xs">{expanded ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* Expanded Details */}
      {expanded && (
        <div className="px-4 pb-4 pt-1 space-y-3" style={{ borderTop: '1px solid #21262D' }}>
          {finding.original_code && (
            <div className="rounded-lg overflow-hidden">
              <div className="px-3 py-1 text-[10px] text-slate-500 bg-[#0D1117]">Código actual</div>
              <pre className="px-3 py-2 text-xs text-red-400/80 bg-[#0D1117] overflow-x-auto">
                <code>{finding.original_code}</code>
              </pre>
            </div>
          )}

          {finding.suggested_fix && (
            <div className="rounded-lg overflow-hidden">
              <div className="px-3 py-1 text-[10px] text-slate-500 bg-[#0D1117]">
                Sugerencia de fix
              </div>
              <pre className="px-3 py-2 text-xs text-emerald-400/80 bg-[#0D1117] overflow-x-auto">
                <code>{finding.suggested_fix}</code>
              </pre>
            </div>
          )}

          {finding.suggested_fix && !isApplied && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!isKillSwitchActive) {
                  onApplyFix(finding);
                }
              }}
              disabled={isKillSwitchActive}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 flex items-center gap-1.5 ${
                isKillSwitchActive
                  ? 'opacity-50 cursor-not-allowed bg-rose-950/30 text-rose-400 border border-rose-800/40'
                  : 'hover:brightness-110 active:scale-95'
              }`}
              style={
                isKillSwitchActive
                  ? undefined
                  : {
                      background: 'linear-gradient(135deg, #10B98120, #05966920)',
                      border: '1px solid #10B98140',
                      color: '#10B981',
                    }
              }
              title={
                isKillSwitchActive
                  ? 'Kill-Switch ACTIVO: Las modificaciones en disco están bloqueadas'
                  : 'Aplicar cambio con snapshot seguro'
              }
            >
              {isKillSwitchActive ? '🛑 Bloqueado (Kill-Switch)' : '✅ Aplicar Fix'}
            </button>
          )}

          {isApplied && (
            <span className="text-xs text-emerald-500 flex items-center gap-1">✓ Fix aplicado</span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────────────────────────────

export function CodeInspectionPanel({
  report,
  isLoading,
  onApplyFix,
  onApplyAll,
  onClose,
  appliedFixes,
  isKillSwitchActive = false,
}: CodeInspectionPanelProps) {
  const [filterSeverity, setFilterSeverity] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);

  const filteredFindings =
    report?.findings.filter((f) => {
      if (filterSeverity && f.severity !== filterSeverity) return false;
      if (filterCategory && f.category !== filterCategory) return false;
      return true;
    }) ?? [];

  const fixableFindings = filteredFindings.filter(
    (f) => f.suggested_fix && !appliedFixes.has(f.id)
  );

  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-4 py-16 rounded-2xl"
        style={{ background: '#0D111780', border: '1px solid #21262D' }}
      >
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 rounded-full border-2 border-t-emerald-500 border-r-transparent border-b-transparent border-l-transparent animate-spin" />
          <div
            className="absolute inset-2 rounded-full border-2 border-t-transparent border-r-emerald-400 border-b-transparent border-l-transparent animate-spin"
            style={{ animationDuration: '1.5s', animationDirection: 'reverse' }}
          />
          <span className="absolute inset-0 flex items-center justify-center text-lg">🔍</span>
        </div>
        <div className="text-center">
          <p className="text-sm text-white font-medium">Inspeccionando código…</p>
          <p className="text-[11px] text-slate-500 mt-1">
            Analizando seguridad, rendimiento, SEO y accesibilidad en Rust (&lt;2ms)
          </p>
        </div>
      </div>
    );
  }

  if (!report) return null;

  return (
    <div
      className="flex flex-col rounded-2xl overflow-hidden"
      style={{
        background: 'linear-gradient(160deg, #0D1117 0%, #0a0f1a 60%, #0D1117 100%)',
        border: '1px solid #21262D',
        maxHeight: '70vh',
      }}
    >
      {/* ── Header ── */}
      <div
        className="flex items-center justify-between px-5 py-4 flex-shrink-0"
        style={{
          background: 'linear-gradient(90deg, #0D1117, #161B22)',
          borderBottom: '1px solid #21262D',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #7C3AED, #3B82F6)',
              boxShadow: '0 0 16px #7C3AED40',
            }}
          >
            🔍
          </div>
          <div>
            <h2 className="text-white font-semibold text-sm">Inspección de Código</h2>
            <p className="text-slate-500 text-[10px]">
              {report.files_analyzed} archivo{report.files_analyzed !== 1 && 's'} ·{' '}
              {report.total_findings} hallazgo{report.total_findings !== 1 && 's'} ·{' '}
              {(report.latency_us / 1000).toFixed(1)}ms
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {fixableFindings.length > 0 && (
            <button
              onClick={() => {
                if (!isKillSwitchActive) {
                  onApplyAll(fixableFindings);
                }
              }}
              disabled={isKillSwitchActive}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-150 flex items-center gap-1.5 ${
                isKillSwitchActive
                  ? 'opacity-50 cursor-not-allowed bg-rose-950/30 text-rose-400 border border-rose-800/40'
                  : 'hover:brightness-110 active:scale-95'
              }`}
              style={
                isKillSwitchActive
                  ? undefined
                  : {
                      background: 'linear-gradient(135deg, #10B98120, #05966920)',
                      border: '1px solid #10B98140',
                      color: '#10B981',
                    }
              }
              title={
                isKillSwitchActive
                  ? 'Kill-Switch ACTIVO: Las modificaciones en disco están bloqueadas'
                  : 'Aplicar todos los cambios con snapshot seguro'
              }
            >
              {isKillSwitchActive ? '🛑 Bloqueado' : `🚀 Aplicar Todos (${fixableFindings.length})`}
            </button>
          )}
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/5 transition-colors"
          >
            ✕
          </button>
        </div>
      </div>

      {/* ── Score rings ── */}
      <div
        className="flex items-center justify-center gap-8 py-4 flex-shrink-0"
        style={{ borderBottom: '1px solid #21262D15' }}
      >
        <ScoreRing label="Seguridad" score={report.summary.security_score} color="#EF4444" />
        <ScoreRing label="Rendimiento" score={report.summary.performance_score} color="#F59E0B" />
        <ScoreRing label="SEO" score={report.summary.seo_score} color="#3B82F6" />
      </div>

      {/* ── Filters ── */}
      <div
        className="flex gap-2 px-5 py-2.5 flex-shrink-0 overflow-x-auto"
        style={{ borderBottom: '1px solid #21262D15' }}
      >
        {/* Severity filters */}
        {(['error', 'warning', 'info'] as const).map((sev) => {
          const count = report.findings.filter((f) => f.severity === sev).length;
          if (count === 0) return null;
          const cfg = SEVERITY_CONFIG[sev];
          const isActive = filterSeverity === sev;
          return (
            <button
              key={sev}
              onClick={() => setFilterSeverity(isActive ? null : sev)}
              className="flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono transition-all duration-150"
              style={{
                background: isActive ? cfg.bg : '#161B22',
                border: `1px solid ${isActive ? cfg.border : '#30363D'}`,
                color: isActive ? cfg.color : '#8B949E',
              }}
            >
              {cfg.icon} {count}
            </button>
          );
        })}

        <div className="w-px bg-[#21262D] mx-1" />

        {/* Category filters */}
        {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => {
          const count = report.findings.filter((f) => f.category === key).length;
          if (count === 0) return null;
          const isActive = filterCategory === key;
          return (
            <button
              key={key}
              onClick={() => setFilterCategory(isActive ? null : key)}
              className="flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono transition-all duration-150"
              style={{
                background: isActive ? '#10B98115' : '#161B22',
                border: `1px solid ${isActive ? '#10B98140' : '#30363D'}`,
                color: isActive ? '#10B981' : '#8B949E',
              }}
            >
              {cfg.icon} {count}
            </button>
          );
        })}
      </div>

      {/* ── Findings list ── */}
      <div
        className="flex-1 overflow-y-auto px-4 py-3 space-y-2"
        style={{ scrollBehavior: 'smooth' }}
      >
        {filteredFindings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <span className="text-3xl mb-3">✅</span>
            <p className="text-sm text-white font-medium">Sin hallazgos</p>
            <p className="text-[11px] text-slate-500 mt-1">
              {filterSeverity || filterCategory
                ? 'No hay resultados para estos filtros.'
                : '¡El código pasa todas las inspecciones!'}
            </p>
          </div>
        ) : (
          filteredFindings.map((finding) => (
            <FindingCard
              key={finding.id}
              finding={finding}
              onApplyFix={onApplyFix}
              isApplied={appliedFixes.has(finding.id)}
              isKillSwitchActive={isKillSwitchActive}
            />
          ))
        )}
      </div>

      {/* ── Footer ── */}
      <div
        className="flex-shrink-0 px-5 py-2 text-center"
        style={{ borderTop: '1px solid #21262D' }}
      >
        <p className="text-[10px] text-slate-700">
          Motor de Inspección · Procesado en Rust · Zero Privacy Egress · Determinístico
        </p>
      </div>
    </div>
  );
}
