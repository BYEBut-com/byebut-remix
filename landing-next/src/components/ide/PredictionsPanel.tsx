/**
 * PredictionsPanel - 7 motores de predicción Rust en IDE Dashboard
 *
 * Tabs:
 * 1. Code Analysis (ImperialIntelligence)
 * 2. Predictions (PredictionEngine)
 * 3. Insights (IntelligenceCore + OpenAI)
 * 4. Workflow (WorkflowOptimizer)
 * 5. Creativity (CreativityEngine)
 * 6. Technology (TechnologyResearcher)
 * 7. Market (MarketResearchEngine)
 *
 * Modo compacto: Solo 3 tabs principales (Code Analysis, Predictions, Insights)
 */

'use client';

import React, { useState, useCallback, useReducer } from 'react';
import {
  Bot,
  FileText,
  Search,
  GitBranch,
  AlertCircle,
  Activity,
  Sparkles,
  RefreshCw,
  Play,
  CheckCircle,
  X,
  Clock,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  ShieldAlert,
  Terminal,
  Folder,
  Rocket,
  TrendingUp,
  Download,
  Minimize2,
  Book,
  Zap,
} from 'lucide-react';
import type {
  PredictionsPanelState,
  PredictionsTab,
  CodeScanResult,
  Vulnerability,
  OptimizationOpportunity,
  OptimizationPrediction,
  ComprehensiveInsight,
  SeverityLevel,
  PredictionScope,
  BusinessSegment,
  ComprehensivePredictionBatch,
  InsightType,
  Urgency,
  AgentStatusResponse,
  FrontendAnalysisResponse,
} from './types';
import * as RustAPI from '@/lib/rust-sidecar-api';

interface PredictionsPanelProps {
  compact?: boolean;
}

interface PredictionAction {
  type:
    | 'SET_LOADING'
    | 'SET_SCAN_RESULT'
    | 'SET_PREDICTIONS'
    | 'SET_INSIGHTS'
    | 'SET_VULNERABILITIES'
    | 'SET_OPPORTUNITIES'
    | 'SET_ERROR'
    | 'SET_AGENT_STATUS'
    | 'CLEAR_ERROR'
    | 'RESET'
    | 'SET_WORKFLOWS'
    | 'SET_CREATIVITY'
    | 'SET_TECHNOLOGY'
    | 'SET_MARKET';
  payload?: unknown;
}

// Constants
const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  critical: 'bg-red-900 text-red-100 border-red-700',
  high: 'bg-orange-900 text-orange-100 border-orange-700',
  medium: 'bg-yellow-900 text-yellow-100 border-yellow-700',
  low: 'bg-blue-900 text-blue-100 border-blue-700',
  info: 'bg-slate-700 text-slate-100 border-slate-600',
};

const INSIGHT_TYPE_COLORS: Record<InsightType, string> = {
  opportunity: 'bg-green-900 text-green-100',
  warning: 'bg-yellow-900 text-yellow-100',
  suggestion: 'bg-blue-900 text-blue-100',
  innovation: 'bg-purple-900 text-purple-100',
  market_trend: 'bg-teal-900 text-teal-100',
  technology_trend: 'bg-indigo-900 text-indigo-100',
};

const URGENCY_COLORS: Record<Urgency, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-slate-500',
};

// Initial state
const initialState: PredictionsPanelState = {
  scanResult: undefined,
  predictions: [],
  insights: [],
  vulnerabilities: [],
  opportunities: [],
  agentStatus: {
    status: 'connecting',
    version: '',
    uptime_seconds: 0,
    active_modules: [],
    capabilities: [],
    openai_configured: false,
  },
  loading: {
    scan: false,
    predictions: false,
    insights: false,
    frontend: false,
    workflow: false,
    creativity: false,
    technology: false,
    market: false,
    autonomous_gen: false,
    domain: false,
    knowledge: false,
    comprehensive: false,
  },
  errors: {},
  lastUpdate: {},
};

// Reducer
function predictionsReducer(
  state: PredictionsPanelState,
  action: PredictionAction
): PredictionsPanelState {
  switch (action.type) {
    case 'SET_LOADING':
      return {
        ...state,
        loading: { ...state.loading, [action.payload as string]: true },
      };
    case 'SET_SCAN_RESULT': {
      const scanResult = action.payload as CodeScanResult;
      return {
        ...state,
        scanResult,
        vulnerabilities: scanResult.vulnerabilities_found > 0 ? [] : state.vulnerabilities,
        opportunities: scanResult.opportunities_found > 0 ? [] : state.opportunities,
        loading: { ...state.loading, scan: false },
        lastUpdate: { ...state.lastUpdate, scan: new Date().toISOString() },
      };
    }
    case 'SET_PREDICTIONS':
      return {
        ...state,
        predictions: (action.payload as OptimizationPrediction[]) || [],
        loading: { ...state.loading, predictions: false },
        lastUpdate: { ...state.lastUpdate, predictions: new Date().toISOString() },
      };
    case 'SET_INSIGHTS':
      return {
        ...state,
        insights: (action.payload as ComprehensiveInsight[]) || [],
        loading: { ...state.loading, insights: false },
        lastUpdate: { ...state.lastUpdate, insights: new Date().toISOString() },
      };
    case 'SET_VULNERABILITIES':
      return {
        ...state,
        vulnerabilities: (action.payload as Vulnerability[]) || [],
      };
    case 'SET_OPPORTUNITIES':
      return {
        ...state,
        opportunities: (action.payload as OptimizationOpportunity[]) || [],
      };
    case 'SET_ERROR': {
      const { key, msg } = action.payload as { key: string; msg: string };
      return {
        ...state,
        errors: { ...state.errors, [key]: msg },
        loading: { ...state.loading, [key]: false },
      };
    }
    case 'SET_AGENT_STATUS':
      return {
        ...state,
        agentStatus: (action.payload as AgentStatusResponse) || undefined,
      };
    case 'CLEAR_ERROR':
      return {
        ...state,
        errors: { ...state.errors, [action.payload as string]: undefined },
      };
    default:
      return state;
  }
}

// Tab definitions
const ALL_TABS: { id: PredictionsTab; label: string; icon: React.FC<any> }[] = [
  { id: 'autonomous_gen', label: 'App Gen (Rust)', icon: Bot },
  { id: 'code_analysis', label: 'Code Analysis', icon: FileText },
  { id: 'predictions', label: 'Predictions', icon: Sparkles },
  { id: 'insights', label: 'Insights', icon: Activity },
  { id: 'workflow', label: 'Workflow', icon: RefreshCw },
  { id: 'creativity', label: 'Creativity', icon: Play },
  { id: 'technology', label: 'Technology', icon: Search },
  { id: 'market', label: 'Market', icon: GlobeIcon },
  { id: 'domain', label: 'Domain (8 Segments)', icon: ShieldAlert },
  { id: 'knowledge', label: 'General Knowledge', icon: Book },
  { id: 'comprehensive', label: 'Comprehensive', icon: Zap },
];

const COMPACT_TABS: { id: PredictionsTab; label: string; icon: React.FC<any> }[] = [
  { id: 'code_analysis', label: 'Code Analysis', icon: FileText },
  { id: 'predictions', label: 'Predictions', icon: Sparkles },
  { id: 'insights', label: 'Insights', icon: Activity },
];

// Mock component for missing icons
function GlobeIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </svg>
  );
}

// Summary Card Component
function SummaryCard({
  title,
  value,
  subtext,
  color = 'bg-[#151B2E]',
}: {
  title: string;
  value: string | number;
  subtext?: string;
  color?: string;
}) {
  return (
    <div className={`${color} rounded-lg p-3 border border-white/[0.08]`}>
      <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-500 mb-0.5">
        {title}
      </div>
      <div className="text-xl font-bold font-mono text-slate-100 tabular-nums">{value}</div>
      {subtext && <div className="text-[10px] font-mono text-slate-400 mt-0.5">{subtext}</div>}
    </div>
  );
}

// Severity Badge
function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  return (
    <span
      className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium border ${SEVERITY_COLORS[severity]}`}
    >
      {severity.toUpperCase()}
    </span>
  );
}

// Priority Badge
function PriorityBadge({ priority }: { priority: number }) {
  const getColor = () => {
    if (priority >= 8) return 'bg-emerald-600';
    if (priority >= 5) return 'bg-amber-600';
    return 'bg-rose-600';
  };
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${getColor()} text-white`}
    >
      {priority}/10
    </span>
  );
}

// Loading Spinner
function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center p-4">
      <div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent" />
    </div>
  );
}

// Error Alert
function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-950/30 border border-red-800/60 rounded-lg p-3 flex items-start gap-2.5">
      <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={16} />
      <div className="flex-1 min-w-0">
        <p className="text-red-200 text-xs font-medium">{message}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-2 px-2.5 py-1 bg-red-700/80 hover:bg-red-600 text-white rounded text-[11px] font-medium transition active:scale-[0.98]"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

// Tab Content: Code Analysis
function CodeAnalysisTab({
  state,
  onScan,
  onGetVulnerabilities,
  onGetOpportunities,
  compact = false,
}: {
  state: PredictionsPanelState;
  onScan: () => void;
  onGetVulnerabilities: () => void;
  onGetOpportunities: () => void;
  compact?: boolean;
}) {
  const padding = compact ? 'p-3' : 'p-4';
  const headerSize = compact ? 'text-sm' : 'text-lg';
  const buttonSize = compact ? 'text-xs' : 'text-sm';
  const iconSize = compact ? 12 : 16;

  return (
    <div className={`${padding} space-y-${compact ? '4' : '6'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className={`${headerSize} font-semibold text-white`}>Code Analysis</h3>
          <p className={`${compact ? 'text-xs' : 'text-sm'} text-slate-400`}>
            Escaneo de codebase y análisis de calidad
          </p>
          {state.scanResult?.analysis_method === 'bounded_static_heuristics' && (
            <p className="mt-1 text-xs text-amber-300">
              Análisis estático heurístico; confirma los hallazgos antes de tratarlos como
              vulnerabilidades.
              {state.scanResult.files_skipped_oversize
                ? ` Se omitieron ${state.scanResult.files_skipped_oversize} archivos mayores a 4 MiB.`
                : ''}
            </p>
          )}
        </div>
        <button
          onClick={onScan}
          disabled={state.loading.scan}
          className={`flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition ${buttonSize}`}
        >
          {state.loading.scan ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
              Escaneando...
            </>
          ) : (
            <>
              <Search size={iconSize} />
              Escanear Codebase
            </>
          )}
        </button>
      </div>

      {state.errors.scan && <ErrorAlert message={state.errors.scan} onRetry={onScan} />}

      {state.scanResult ? (
        <>
          {/* Summary Cards */}
          <div
            className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'} gap-${compact ? '2' : '4'}`}
          >
            <SummaryCard
              title="Archivos escaneados"
              value={state.scanResult.files_scanned}
              color="bg-slate-800"
            />
            <SummaryCard
              title="Vulnerabilidades"
              value={state.scanResult.vulnerabilities_found}
              subtext={`${state.vulnerabilities.length} local`}
              color={
                state.scanResult.vulnerabilities_found > 0
                  ? 'bg-red-900/20 border-red-700'
                  : 'bg-green-900/20 border-green-700'
              }
            />
            <SummaryCard
              title="Oportunidades"
              value={state.scanResult.opportunities_found}
              subtext={`${state.opportunities.length} local`}
              color={
                state.scanResult.opportunities_found > 0
                  ? 'bg-yellow-900/20 border-yellow-700'
                  : 'bg-blue-900/20 border-blue-700'
              }
            />
            <SummaryCard
              title="Salud general"
              value={`${state.scanResult.overall_health_score}/100`}
              color={
                state.scanResult.overall_health_score >= 80
                  ? 'bg-green-900/20 border-green-700'
                  : state.scanResult.overall_health_score >= 50
                    ? 'bg-yellow-900/20 border-yellow-700'
                    : 'bg-red-900/20 border-red-700'
              }
            />
          </div>

          {!compact && (
            <>
              {/* Scores */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <SummaryCard
                  title="Seguridad"
                  value={`${state.scanResult.security_score}/100`}
                  subtext={
                    state.scanResult.security_score >= 80
                      ? 'Excelente'
                      : state.scanResult.security_score >= 50
                        ? 'Aceptable'
                        : 'Crítico'
                  }
                  color={
                    state.scanResult.security_score >= 80
                      ? 'bg-green-900/20 border-green-700'
                      : state.scanResult.security_score >= 50
                        ? 'bg-yellow-900/20 border-yellow-700'
                        : 'bg-red-900/20 border-red-700'
                  }
                />
                <SummaryCard
                  title="Rendimiento"
                  value={`${state.scanResult.performance_score}/100`}
                  subtext={
                    state.scanResult.performance_score >= 80
                      ? 'Excelente'
                      : state.scanResult.performance_score >= 50
                        ? 'Aceptable'
                        : 'Crítico'
                  }
                  color={
                    state.scanResult.performance_score >= 80
                      ? 'bg-green-900/20 border-green-700'
                      : state.scanResult.performance_score >= 50
                        ? 'bg-yellow-900/20 border-yellow-700'
                        : 'bg-red-900/20 border-red-700'
                  }
                />
                <SummaryCard
                  title="Mantenibilidad"
                  value={`${state.scanResult.maintainability_score}/100`}
                  subtext={
                    state.scanResult.maintainability_score >= 80
                      ? 'Excelente'
                      : state.scanResult.maintainability_score >= 50
                        ? 'Aceptable'
                        : 'Crítico'
                  }
                  color={
                    state.scanResult.maintainability_score >= 80
                      ? 'bg-green-900/20 border-green-700'
                      : state.scanResult.maintainability_score >= 50
                        ? 'bg-yellow-900/20 border-yellow-700'
                        : 'bg-red-900/20 border-red-700'
                  }
                />
                <SummaryCard
                  title="Deuda técnica"
                  value={`${state.scanResult.tech_debt_score}/100`}
                  subtext={
                    state.scanResult.tech_debt_score <= 20
                      ? 'Baja'
                      : state.scanResult.tech_debt_score <= 50
                        ? 'Media'
                        : 'Alta'
                  }
                  color={
                    state.scanResult.tech_debt_score <= 20
                      ? 'bg-green-900/20 border-green-700'
                      : state.scanResult.tech_debt_score <= 50
                        ? 'bg-yellow-900/20 border-yellow-700'
                        : 'bg-red-900/20 border-red-700'
                  }
                />
              </div>
            </>
          )}

          {/* Vulnerabilities Table */}
          {state.vulnerabilities.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <ShieldAlert className="text-red-500" size={18} />
                <h4 className="font-medium text-white">Vulnerabilidades detectadas</h4>
                <button
                  onClick={onGetVulnerabilities}
                  className="ml-auto text-xs text-blue-400 hover:text-blue-300"
                >
                  <RefreshCw size={12} className="inline" /> Actualizar
                </button>
              </div>
              <div className="overflow-x-auto border border-slate-700 rounded-lg">
                <table className="w-full text-left">
                  <thead className="bg-slate-800 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-2">Severidad</th>
                      <th className="px-4 py-2">Título</th>
                      <th className="px-4 py-2">Ubicación</th>
                      <th className="px-4 py-2">Fix recomendado</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {state.vulnerabilities.map((vuln) => (
                      <tr key={vuln.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="px-4 py-2">
                          <SeverityBadge severity={vuln.severity} />
                        </td>
                        <td className="px-4 py-2 text-slate-200">{vuln.title}</td>
                        <td className="px-4 py-2 text-slate-400 text-xs font-mono">
                          {vuln.file_path}:{vuln.line_number}
                        </td>
                        <td className="px-4 py-2 text-slate-300 text-xs max-w-xs truncate">
                          {vuln.recommended_fix}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Opportunities */}
          {state.opportunities.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="text-yellow-500" size={18} />
                <h4 className="font-medium text-white">Oportunidades de optimización</h4>
                <button
                  onClick={onGetOpportunities}
                  className="ml-auto text-xs text-blue-400 hover:text-blue-300"
                >
                  <RefreshCw size={12} className="inline" /> Actualizar
                </button>
              </div>
              <div className="space-y-2">
                {state.opportunities.map((opp) => (
                  <div
                    key={opp.id}
                    className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 flex items-start gap-3"
                  >
                    <div className="mt-1">
                      <PriorityBadge priority={opp.priority} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h5 className="font-medium text-white text-sm">{opp.title}</h5>
                      </div>
                      <p className="text-slate-400 text-xs mb-2">{opp.description}</p>
                      <div className="flex gap-2 text-xs text-slate-500">
                        <span>Categoría: {opp.category}</span>
                        <span>•</span>
                        <span>Esfuerzo: {opp.effort_level}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty state */}
          {!state.vulnerabilities.length && !state.opportunities.length && (
            <div className="text-center py-8 text-slate-500">
              <CheckCircle size={48} className="mx-auto mb-3 text-green-500" />
              <p className="text-sm">No se encontraron problemas críticos</p>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12 border-2 border-dashed border-slate-700 rounded-lg">
          <FileText size={48} className="mx-auto mb-3 text-slate-600" />
          <p className="text-slate-400">Haz clic en "Escanear Codebase" para comenzar</p>
        </div>
      )}
    </div>
  );
}

// Tab Content: Predictions
function PredictionsTab({
  state,
  onGenerate,
  compact = false,
}: {
  state: PredictionsPanelState;
  onGenerate: () => void;
  compact?: boolean;
}) {
  const padding = compact ? 'p-3' : 'p-4';
  const headerSize = compact ? 'text-sm' : 'text-lg';
  const buttonSize = compact ? 'text-xs' : 'text-sm';
  const iconSize = compact ? 12 : 16;

  const getImpactBadge = (score: number) => {
    if (score >= 80) return 'bg-green-500';
    if (score >= 50) return 'bg-yellow-500';
    return 'bg-orange-500';
  };

  const getRiskBadge = (score: number) => {
    if (score >= 80) return 'bg-red-500';
    if (score >= 50) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  return (
    <div className={`${padding} space-y-${compact ? '4' : '6'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className={`${headerSize} font-semibold text-white`}>Predictions</h3>
          <p className={`${compact ? 'text-xs' : 'text-sm'} text-slate-400`}>
            Optimizaciones con predicción de ROI
          </p>
        </div>
        <button
          onClick={onGenerate}
          disabled={state.loading.predictions}
          className={`flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition ${buttonSize}`}
        >
          {state.loading.predictions ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
              Generando...
            </>
          ) : (
            <>
              <Sparkles size={iconSize} />
              Generar Predicciones
            </>
          )}
        </button>
      </div>

      {state.errors.predictions && (
        <ErrorAlert message={state.errors.predictions} onRetry={onGenerate} />
      )}

      {state.predictions.length > 0 ? (
        <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'} gap-4`}>
          {state.predictions.map((prediction) => (
            <div
              key={prediction.id}
              className="bg-slate-800/50 border border-slate-700 rounded-lg p-5 hover:border-purple-500 transition"
            >
              <div className="flex items-start justify-between mb-3">
                <h4 className="font-semibold text-white">{prediction.title}</h4>
                <PriorityBadge priority={prediction.priority_score} />
              </div>

              <p className="text-slate-300 text-sm mb-4">{prediction.description}</p>

              <div className="flex flex-wrap gap-2 mb-4">
                <span className="px-2 py-1 rounded text-xs bg-blue-900/30 text-blue-300 border border-blue-700/50">
                  {prediction.category}
                </span>
                <span className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 border border-slate-600">
                  {prediction.source === 'code' ? 'Code Analysis' : 'Market Data'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <span className="text-xs text-slate-500">Impacto</span>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-16 h-2 rounded-full ${getImpactBadge(prediction.impact_score)}`}
                    />
                    <span className="text-xs text-slate-300">{prediction.impact_score}/100</span>
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Riesgo</span>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-16 h-2 rounded-full ${getRiskBadge(prediction.risk_score)}`}
                    />
                    <span className="text-xs text-slate-300">{prediction.risk_score}/100</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/50 rounded-lg p-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Costo</span>
                  <span className="text-white">
                    ${prediction.estimated_cost_usd?.toFixed(2) || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tiempo</span>
                  <span className="text-white">
                    {prediction.estimated_time_hours?.toFixed(1) || 'N/A'}h
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">ROI</span>
                  <span className="text-green-400">
                    {prediction.roi_months?.toFixed(1) || 'N/A'} meses
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Confianza</span>
                  <span className="text-white">{prediction.confidence_pct}%</span>
                </div>
              </div>

              <button className="w-full mt-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm transition">
                Ejecutar optimización
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 border-2 border-dashed border-slate-700 rounded-lg">
          <Sparkles size={48} className="mx-auto mb-3 text-purple-500" />
          <p className="text-slate-400">Haz clic en "Generar Predicciones" para comenzar</p>
        </div>
      )}
    </div>
  );
}

// Tab Content: Insights
function InsightsTab({
  state,
  onGetInsights,
  compact = false,
}: {
  state: PredictionsPanelState;
  onGetInsights: () => void;
  compact?: boolean;
}) {
  const padding = compact ? 'p-3' : 'p-4';
  const headerSize = compact ? 'text-sm' : 'text-lg';
  const buttonSize = compact ? 'text-xs' : 'text-sm';
  const iconSize = compact ? 12 : 16;

  return (
    <div className={`${padding} space-y-${compact ? '4' : '6'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className={`${headerSize} font-semibold text-white`}>Insights</h3>
          <p className={`${compact ? 'text-xs' : 'text-sm'} text-slate-400`}>
            Insights comprehensivos con IA
          </p>
        </div>
        <button
          onClick={onGetInsights}
          disabled={state.loading.insights}
          className={`flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition ${buttonSize}`}
        >
          {state.loading.insights ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
              Obteniendo...
            </>
          ) : (
            <>
              <Activity size={iconSize} />
              Obtener Insights
            </>
          )}
        </button>
      </div>

      {state.errors.insights && (
        <ErrorAlert message={state.errors.insights} onRetry={onGetInsights} />
      )}

      {state.insights.length > 0 ? (
        <div className="space-y-3">
          {state.insights.map((insight) => (
            <div
              key={insight.insight_id}
              className="bg-slate-800/50 border border-slate-700 rounded-lg p-4"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium text-white ${INSIGHT_TYPE_COLORS[insight.insight_type]}`}
                  >
                    {insight.insight_type.toUpperCase()}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${URGENCY_COLORS[insight.urgency]}`} />
                  <span className="text-xs text-slate-400">{insight.urgency.toUpperCase()}</span>
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(insight.generated_at).toLocaleString()}
                </span>
              </div>

              <h4 className="font-medium text-white mb-2">{insight.title}</h4>
              <p className="text-slate-300 text-sm mb-3">{insight.description}</p>

              {insight.actionable_items.length > 0 && (
                <div className="bg-slate-900/30 rounded-lg p-3 space-y-2">
                  <span className="text-xs text-slate-400">Actionable items:</span>
                  {insight.actionable_items.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-sm">
                      <CheckCircle size={14} className="text-green-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-slate-200">{item.action}</p>
                        <p className="text-xs text-slate-500">
                          Effort: {item.estimated_effort} • Benefit: {item.expected_benefit}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 mt-3 text-xs text-slate-500">
                <span>Confidence: {insight.confidence}%</span>
                <span>Source: {insight.generated_by}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 border-2 border-dashed border-slate-700 rounded-lg">
          <Activity size={48} className="mx-auto mb-3 text-teal-500" />
          <p className="text-slate-400">Haz clic en "Obtener Insights" para comenzar</p>
        </div>
      )}
    </div>
  );
}

// Generic Engine Result Display Component
interface EngineGenericResult {
  engine: string;
  confidence: number;
  insights: string[];
  suggestions: string[];
  warnings: string[];
  metrics: Record<string, number>;
}

function EngineGenericTab({
  engineKey,
  title,
  description,
  buttonLabel,
  icon: Icon,
  colorScheme,
}: {
  engineKey: 'workflow' | 'creativity' | 'technology' | 'market';
  title: string;
  description: string;
  buttonLabel: string;
  icon: React.FC<any>;
  colorScheme: {
    btn: string;
    badge: string;
    border: string;
  };
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EngineGenericResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await RustAPI.analyzeEngine(engineKey, {
        app_id: 'ide-workspace',
        generated_files: {
          'server/index.ts': '// Production server entrypoint',
          'src/App.tsx': '// Main application UI container',
        },
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al invocar motor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm md:text-base font-semibold text-white flex items-center gap-2">
            <Icon size={16} />
            {title}
          </h3>
          <p className="text-xs text-slate-400">{description}</p>
        </div>
        <button
          onClick={handleRun}
          disabled={loading}
          className={`flex items-center gap-2 px-3 py-1.5 ${colorScheme.btn} hover:opacity-90 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition text-xs font-medium`}
        >
          {loading ? (
            <>
              <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent" />
              Ejecutando...
            </>
          ) : (
            <>
              <Icon size={13} />
              {buttonLabel}
            </>
          )}
        </button>
      </div>

      {error && <ErrorAlert message={error} onRetry={handleRun} />}

      {result ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <SummaryCard
              title="Confianza"
              value={`${Math.round(result.confidence * 100)}%`}
              color="bg-slate-800"
            />
            {Object.entries(result.metrics).map(([key, val]) => (
              <SummaryCard
                key={key}
                title={key.replace(/_/g, ' ')}
                value={
                  typeof val === 'number'
                    ? Number.isInteger(val)
                      ? val
                      : val.toFixed(1)
                    : String(val)
                }
                color="bg-slate-800"
              />
            ))}
          </div>

          {result.warnings.length > 0 && (
            <div className="bg-amber-950/30 border border-amber-800/60 rounded-lg p-3 space-y-1">
              <h5 className="text-xs font-semibold text-amber-300">Advertencias observadas</h5>
              {result.warnings.map((w, idx) => (
                <p key={idx} className="text-xs text-amber-200">
                  ⚠ {w}
                </p>
              ))}
            </div>
          )}

          {result.insights.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-semibold uppercase text-slate-400 tracking-wider">
                Insights del motor
              </h5>
              <div className="space-y-1.5">
                {result.insights.map((ins, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-800/40 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200"
                  >
                    💡 {ins}
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.suggestions.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-semibold uppercase text-slate-400 tracking-wider">
                Sugerencias priorizadas
              </h5>
              <div className="space-y-1.5">
                {result.suggestions.map((sug, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-800/40 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-300 flex items-start gap-2"
                  >
                    <CheckCircle size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                    <span>{sug}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-10 border-2 border-dashed border-slate-700 rounded-lg">
          <Icon size={40} className="mx-auto mb-2 text-slate-500 opacity-60" />
          <p className="text-xs text-slate-400">
            Haz clic en "{buttonLabel}" para ejecutar el análisis real
          </p>
        </div>
      )}
    </div>
  );
}

function WorkflowTab() {
  return (
    <EngineGenericTab
      engineKey="workflow"
      title="Workflow Optimization Engine"
      description="Analiza tu productividad de desarrollo y ciclo CI/CD"
      buttonLabel="Optimizar Workflow"
      icon={RefreshCw}
      colorScheme={{
        btn: 'bg-indigo-600',
        badge: 'bg-indigo-900',
        border: 'border-indigo-700',
      }}
    />
  );
}

function CreativityTab() {
  return (
    <EngineGenericTab
      engineKey="creativity"
      title="Creativity & Exploration Engine"
      description="Genera soluciones no convencionales y mejoras de diseño"
      buttonLabel="Explorar Ideas"
      icon={Play}
      colorScheme={{
        btn: 'bg-yellow-600',
        badge: 'bg-yellow-900',
        border: 'border-yellow-700',
      }}
    />
  );
}

function TechnologyTab() {
  return (
    <EngineGenericTab
      engineKey="technology"
      title="Technology Researcher"
      description="Evalúa el stack, compatibilidad de librerías y dependencias"
      buttonLabel="Evaluar Tecnologías"
      icon={Search}
      colorScheme={{
        btn: 'bg-purple-600',
        badge: 'bg-purple-900',
        border: 'border-purple-700',
      }}
    />
  );
}

function MarketTab() {
  return (
    <EngineGenericTab
      engineKey="market"
      title="Market Research Engine"
      description="Evalúa oportunidades de mercado, adopción y ventaja competitiva"
      buttonLabel="Analizar Mercado"
      icon={GlobeIcon}
      colorScheme={{
        btn: 'bg-teal-600',
        badge: 'bg-teal-900',
        border: 'border-teal-700',
      }}
    />
  );
}

// Tab Content: Autonomous Gen
function AutonomousGenTab({
  state,
  onGenerate,
}: {
  state: PredictionsPanelState;
  onGenerate: (prompt: string) => void;
}) {
  const [prompt, setPrompt] = useState('');

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Bot size={20} className="text-emerald-400" />
            Autonomous App Generator
          </h3>
          <p className="text-sm text-slate-400">
            Delega la creación de vistas completas al agente de Rust.
          </p>
        </div>
      </div>

      <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
        <label className="block text-sm font-medium text-slate-300 mb-2">
          ¿Qué sección o funcionalidad quieres generar?
        </label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ej: Generame la sección de Enterprise completa con dashboard y gráficos"
          className="w-full h-32 bg-slate-900 border border-slate-700 rounded-lg p-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 transition-colors resize-none"
        />
        <div className="mt-4 flex justify-end">
          <button
            onClick={() => onGenerate(prompt)}
            disabled={state.loading.autonomous_gen || !prompt.trim()}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
          >
            {state.loading.autonomous_gen ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-current border-t-transparent" />
                Forjando código...
              </>
            ) : (
              <>
                <Sparkles size={18} />
                Generar Sección
              </>
            )}
          </button>
        </div>
      </div>

      {state.errors.autonomous_gen && (
        <ErrorAlert message={state.errors.autonomous_gen} onRetry={() => onGenerate(prompt)} />
      )}

      <div className="mt-6 border-t border-slate-700/50 pt-6">
        <h4 className="text-sm font-semibold text-slate-400 mb-3 uppercase tracking-wider">
          Cómo funciona
        </h4>
        <ul className="space-y-2 text-sm text-slate-500">
          <li className="flex gap-2">
            <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" /> El motor de Rust
            parsea el pedido y planifica los archivos.
          </li>
          <li className="flex gap-2">
            <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Escribe los
            componentes en el sistema de archivos (landing-next/src/...).
          </li>
          <li className="flex gap-2">
            <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Ejecuta{' '}
            <code className="text-xs bg-slate-800 px-1 py-0.5 rounded text-slate-300">
              npm run type-check
            </code>{' '}
            para verificar sintaxis.
          </li>
          <li className="flex gap-2">
            <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" /> Aplica
            correcciones automáticas si detecta errores.
          </li>
        </ul>
      </div>
    </div>
  );
}

// Main Component
export default function PredictionsPanel({ compact = false }: PredictionsPanelProps) {
  const tabs = compact ? COMPACT_TABS : ALL_TABS;
  const [activeTab, setActiveTab] = useState<PredictionsTab>(tabs[0].id);
  const [state, dispatch] = useReducer(predictionsReducer, initialState);

  // Handlers
  const handleScanCodebase = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', payload: 'scan' });
    try {
      const result = await RustAPI.scanCodebase();
      dispatch({ type: 'SET_SCAN_RESULT', payload: result });
      // Fetch vulnerabilities and opportunities if found
      if (result.vulnerabilities_found > 0) {
        const vulns = await RustAPI.getVulnerabilities(50);
        dispatch({ type: 'SET_VULNERABILITIES', payload: vulns });
      }
      if (result.opportunities_found > 0) {
        const opps = await RustAPI.getOpportunities(50);
        dispatch({ type: 'SET_OPPORTUNITIES', payload: opps });
      }
    } catch (err) {
      dispatch({
        type: 'SET_ERROR',
        payload: { key: 'scan', msg: err instanceof Error ? err.message : 'Unknown error' },
      });
    }
  }, []);

  const handleGetVulnerabilities = useCallback(async () => {
    try {
      const vulns = await RustAPI.getVulnerabilities(50);
      dispatch({ type: 'SET_VULNERABILITIES', payload: vulns });
    } catch (err) {
      dispatch({
        type: 'SET_ERROR',
        payload: {
          key: 'vulnerabilities',
          msg: err instanceof Error ? err.message : 'Unknown error',
        },
      });
    }
  }, []);

  const handleGetOpportunities = useCallback(async () => {
    try {
      const opps = await RustAPI.getOpportunities(50);
      dispatch({ type: 'SET_OPPORTUNITIES', payload: opps });
    } catch (err) {
      dispatch({
        type: 'SET_ERROR',
        payload: {
          key: 'opportunities',
          msg: err instanceof Error ? err.message : 'Unknown error',
        },
      });
    }
  }, []);

  const handleGeneratePredictions = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', payload: 'predictions' });
    try {
      const predictions = await RustAPI.generatePredictions('code');
      dispatch({ type: 'SET_PREDICTIONS', payload: predictions });
    } catch (err) {
      dispatch({
        type: 'SET_ERROR',
        payload: { key: 'predictions', msg: err instanceof Error ? err.message : 'Unknown error' },
      });
    }
  }, []);

  const handleGenerateComprehensivePredictions = useCallback(
    async (scope: PredictionScope, segment?: BusinessSegment) => {
      dispatch({ type: 'SET_LOADING', payload: 'comprehensive' });
      try {
        const batch = await RustAPI.generateComprehensivePredictions(scope, segment, 100);
        dispatch({ type: 'SET_PREDICTIONS', payload: batch.predictions });
        console.log('[Comprehensive] Metadata:', batch.metadata);
      } catch (err) {
        dispatch({
          type: 'SET_ERROR',
          payload: {
            key: 'comprehensive',
            msg: err instanceof Error ? err.message : 'Unknown error',
          },
        });
      }
    },
    []
  );

  const handleGetInsights = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', payload: 'insights' });
    try {
      const insights = await RustAPI.getInsights('optimizar código y mejorar productividad');
      dispatch({ type: 'SET_INSIGHTS', payload: insights });
    } catch (err) {
      dispatch({
        type: 'SET_ERROR',
        payload: { key: 'insights', msg: err instanceof Error ? err.message : 'Unknown error' },
      });
    }
  }, []);

  const handleGenerateAutonomousApp = useCallback(async (_prompt: string) => {
    dispatch({
      type: 'SET_ERROR',
      payload: {
        key: 'autonomous_gen',
        msg: 'La generación autónoma de apps en Rust todavía no ejecuta generación real. Usa el panel App Generator, conectado al servicio de Express.',
      },
    });
  }, []);

  const handleClearError = useCallback((key: string) => {
    dispatch({ type: 'CLEAR_ERROR', payload: key });
  }, []);

  return (
    <div className="flex flex-col h-full bg-[#090D16] text-slate-100 font-sans select-none overflow-hidden">
      {/* Quick Access to New Panels - Only in full mode */}
      {!compact && (
        <div
          className="flex items-center h-7 px-2.5 gap-1.5 border-b border-white/[0.08] bg-[#0F1422] shrink-0 overflow-x-auto"
          style={{ scrollbarWidth: 'none' }}
        >
          <span className="text-[9px] uppercase font-bold tracking-wider text-slate-500 shrink-0">
            Vistas:
          </span>
          <button
            onClick={() => setActiveTab('code_analysis')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition shrink-0 ${
              activeTab === 'code_analysis'
                ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
            }`}
          >
            <Bot size={11} />
            Code Analysis
          </button>
          <button
            onClick={() => setActiveTab('predictions')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition shrink-0 ${
              activeTab === 'predictions'
                ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
            }`}
          >
            <Search size={11} />
            Predicciones
          </button>
          <button
            onClick={() => setActiveTab('insights')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition shrink-0 ${
              activeTab === 'insights'
                ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
            }`}
          >
            <TrendingUp size={11} />
            Insights
          </button>
          <button
            onClick={() => setActiveTab('workflow')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition shrink-0 ${
              activeTab === 'workflow'
                ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
            }`}
          >
            <Rocket size={11} />
            Workflow
          </button>
        </div>
      )}

      {/* Tab Bar - Fixed 32px (h-8) */}
      <div
        className="flex items-center h-8 px-2 gap-1 border-b border-white/[0.08] bg-[#0F1422] overflow-x-auto shrink-0"
        style={{ scrollbarWidth: 'none' }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-1.5 px-3 h-full text-[11px] font-medium transition-colors duration-100 shrink-0 select-none ${
                isActive
                  ? 'text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <Icon size={13} strokeWidth={1.5} />
              <span>{tab.label}</span>
              {isActive && (
                <span className="absolute bottom-0 left-1 right-1 h-[2px] rounded-full border-b-2 border-blue-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Status Bar - Fixed 28px (h-7) */}
      <div className="flex items-center justify-between h-7 px-3 text-[11px] font-mono text-slate-400 border-b border-white/[0.08] bg-[#090D16] shrink-0">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                state.agentStatus.status === 'connected'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.4)]'
                  : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300">Rust Sidecar:</span>
            <span
              className={
                state.agentStatus.status === 'connected' ? 'text-emerald-400' : 'text-amber-400'
              }
            >
              {state.agentStatus.status}
            </span>
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-500">v{state.agentStatus.version || '0.1.0'}</span>
        </div>
        {Object.keys(state.lastUpdate).length > 0 && (
          <div className="text-right text-slate-500 text-[10px]">
            Sync: {Object.values(state.lastUpdate).pop() || 'N/A'}
          </div>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-auto">
        {activeTab === 'code_analysis' && (
          <CodeAnalysisTab
            state={state}
            onScan={handleScanCodebase}
            onGetVulnerabilities={handleGetVulnerabilities}
            onGetOpportunities={handleGetOpportunities}
            compact={compact}
          />
        )}
        {activeTab === 'predictions' && (
          <PredictionsTab state={state} onGenerate={handleGeneratePredictions} compact={compact} />
        )}
        {activeTab === 'insights' && (
          <InsightsTab state={state} onGetInsights={handleGetInsights} compact={compact} />
        )}
        {activeTab === 'workflow' && <WorkflowTab />}
        {activeTab === 'creativity' && <CreativityTab />}
        {activeTab === 'technology' && <TechnologyTab />}
        {activeTab === 'market' && <MarketTab />}
        {activeTab === 'domain' && (
          <div className="p-4">
            <h3 className="text-lg font-semibold mb-2">Domain Predictions (8 Segments)</h3>
            <p className="text-sm text-slate-400 mb-4">
              Predicciones específicas por segmento de negocio ByeBut.
            </p>
            <button
              onClick={() => handleGenerateComprehensivePredictions('domain', 'families')}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
            >
              Generar predicciones Families
            </button>
          </div>
        )}
        {activeTab === 'knowledge' && (
          <div className="p-4">
            <h3 className="text-lg font-semibold mb-2">General Knowledge</h3>
            <p className="text-sm text-slate-400 mb-4">
              Conocimiento general de Rust, arquitectura y mejores prácticas.
            </p>
            <button
              onClick={() => handleGenerateComprehensivePredictions('code_knowledge')}
              className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 text-sm"
            >
              Generar con conocimiento general
            </button>
          </div>
        )}
        {activeTab === 'comprehensive' && (
          <div className="p-4">
            <h3 className="text-lg font-semibold mb-2">Comprehensive Predictions</h3>
            <p className="text-sm text-slate-400 mb-4">
              Predicciones comprehensivas de todos los motores.
            </p>
            <button
              onClick={() => handleGenerateComprehensivePredictions('comprehensive')}
              className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm"
            >
              Generar predicciones comprehensivas
            </button>
          </div>
        )}
        {activeTab === 'autonomous_gen' && (
          <AutonomousGenTab state={state} onGenerate={handleGenerateAutonomousApp} />
        )}
      </div>
    </div>
  );
}
