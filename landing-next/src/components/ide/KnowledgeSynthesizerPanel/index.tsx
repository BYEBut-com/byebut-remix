'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  Search,
  Book,
  Database,
  BarChart3,
  Network,
  RefreshCw,
  Zap,
  Play,
  ChevronRight,
  AlertCircle,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import type {
  KnowledgeSynthesizerPanelState,
  KnowledgeSynthesizerTab,
  RAGProcessingResult,
  IaeaPublication,
  NuclearProtocol,
  LocalSearchResult,
  KnowledgeMetrics,
  ProcessingDecision,
} from './types';
import { CostTracker } from './CostTracker';
import { KnowledgeGraph } from './KnowledgeGraph';

// === Constants ===
const TABS: {
  id: KnowledgeSynthesizerTab;
  label: string;
  icon: React.FC<{ size?: number; className?: string }>;
}[] = [
  { id: 'query', label: 'RAG Query', icon: Search },
  { id: 'iaea', label: 'IAEA Knowledge', icon: Book },
  { id: 'local', label: 'Local KB', icon: Database },
  { id: 'metrics', label: 'Metrics', icon: BarChart3 },
  { id: 'graph', label: 'Knowledge Graph', icon: Network },
];

const IAEA_CATEGORIES = [
  { value: 'climate', label: 'Climate Change' },
  { value: 'water', label: 'Water Management' },
  { value: 'agriculture', label: 'Food & Agriculture' },
  { value: 'safety', label: 'Nuclear Safety' },
  { value: 'security', label: 'Nuclear Security' },
  { value: 'environment', label: 'Environmental Protection' },
  { value: 'health', label: 'Health' },
  { value: 'industry', label: 'Industry' },
  { value: 'energy', label: 'Energy' },
];

const PROCESSING_PATH_STYLES: Record<string, string> = {
  LocalOnly: 'bg-emerald-950/70 border-emerald-800 text-emerald-300',
  LocalWithContext: 'bg-blue-950/70 border-blue-800 text-blue-300',
  LocalWithLLM: 'bg-purple-950/70 border-purple-800 text-purple-300',
  LLMOnly: 'bg-orange-950/70 border-orange-800 text-orange-300',
  HybridCascade: 'bg-pink-950/70 border-pink-800 text-pink-300',
};

// === Subcomponents ===
function TabButton({
  label,
  icon: Icon,
  isActive,
  onClick,
}: {
  id: KnowledgeSynthesizerTab;
  label: string;
  icon: React.FC<{ size?: number; className?: string }>;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
        isActive
          ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
          : 'bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-700/80'
      }`}
    >
      <Icon size={14} />
      <span>{label}</span>
    </button>
  );
}

function ProcessingPathVisualizer({
  path,
  breakdown,
}: {
  path: string;
  breakdown: {
    local_ai_us: number;
    context_retrieval_us: number;
    llm_call_us: number;
    decision_logic_us: number;
  };
}) {
  const steps = [
    { name: 'Local AI', time: breakdown.local_ai_us },
    { name: 'Context Retrieval', time: breakdown.context_retrieval_us },
    { name: 'LLM Fallback', time: breakdown.llm_call_us },
    { name: 'Decision Engine', time: breakdown.decision_logic_us },
  ].filter((s) => s.time > 0);

  return (
    <div className="space-y-3">
      <div
        className={`inline-block px-2.5 py-1 rounded-md text-xs font-mono font-medium border ${
          PROCESSING_PATH_STYLES[path] || 'bg-slate-800 border-slate-700 text-slate-300'
        }`}
      >
        Path: {path}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {steps.map((step, idx) => (
          <React.Fragment key={step.name}>
            <div className="bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500 uppercase">{step.name}</div>
              <div className="text-xs font-mono font-semibold text-slate-200">{step.time} μs</div>
            </div>
            {idx < steps.length - 1 && (
              <ChevronRight className="text-slate-600 shrink-0" size={14} />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex flex-col items-center justify-center p-12 space-y-2">
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-purple-500 border-t-transparent" />
      <span className="text-xs font-mono text-slate-400">Procesando consulta...</span>
    </div>
  );
}

function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-950/30 border border-red-800/60 rounded-xl p-3 flex items-start gap-3 text-xs">
      <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={16} />
      <div className="flex-1">
        <p className="text-red-200 font-medium">{message}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-2 px-2.5 py-1 bg-red-700/80 hover:bg-red-600 text-white rounded text-[11px] font-medium transition"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

// === Main Component ===
export function KnowledgeSynthesizerPanel() {
  const [state, setState] = useState<KnowledgeSynthesizerPanelState>({
    activeTab: 'query',
    queryInput: 'Analizar absorción de nitrógeno N-15 en mitigación climática de suelos',
    queryLoading: false,
    ragResult: null,
    queryError: null,
    forceLLM: false,
    contextLimit: 5,
    iaeaCategory: 'climate',
    iaeaLoading: false,
    iaeaPublications: [],
    iaeaProtocols: [],
    iaeaError: null,
    iaeaSyncLoading: false,
    iaeaSyncData: null,
    localQueryInput: 'isotopic techniques',
    localLoading: false,
    localResults: [],
    localError: null,
    localTopK: 10,
    metricsLoading: false,
    metrics: null,
    metricsError: null,
    graphLoading: false,
    graphError: null,
    totalCost: 0.0002,
    totalSavings: 0.045,
    costHistory: [],
  });

  // Load metrics on mount
  useEffect(() => {
    handleFetchMetrics();
  }, []);

  // === RAG Query Handlers ===
  const handleRAGQuery = useCallback(async () => {
    if (!state.queryInput.trim()) return;
    setState((prev) => ({ ...prev, queryLoading: true, queryError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/rag/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: state.queryInput,
          user_id: 'user-default',
          force_llm: state.forceLLM,
          context_limit: state.contextLimit,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Error al procesar query`);
      }

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        ragResult: data.result,
        queryLoading: false,
        totalCost: prev.totalCost + (data.processing_summary?.cost_usd || 0),
        totalSavings: prev.totalSavings + (data.processing_summary?.savings_usd || 0),
        costHistory: [
          ...prev.costHistory,
          {
            timestamp: new Date().toISOString(),
            cost: data.processing_summary?.cost_usd || 0,
            savings: data.processing_summary?.savings_usd || 0,
          },
        ],
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        queryError: error instanceof Error ? error.message : 'RAG query failed',
        queryLoading: false,
      }));
    }
  }, [state.queryInput, state.forceLLM, state.contextLimit]);

  // === IAEA Handlers ===
  const handleIaeaScrap = useCallback(async () => {
    setState((prev) => ({ ...prev, iaeaLoading: true, iaeaError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/iaea/scrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: state.iaeaCategory }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Fallo de IAEA Scrap`);
      }

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        iaeaPublications: data.publications || [],
        iaeaLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        iaeaError: error instanceof Error ? error.message : 'IAEA scrap failed',
        iaeaLoading: false,
      }));
    }
  }, [state.iaeaCategory]);

  const handleIaeaProtocols = useCallback(async () => {
    setState((prev) => ({ ...prev, iaeaLoading: true, iaeaError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/iaea/protocols', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: state.iaeaCategory }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Fallo de extracción de protocolos`);
      }

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        iaeaProtocols: data.protocols || [],
        iaeaLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        iaeaError: error instanceof Error ? error.message : 'IAEA protocols extraction failed',
        iaeaLoading: false,
      }));
    }
  }, [state.iaeaCategory]);

  const handleIaeaSync = useCallback(async (source: string) => {
    setState((prev) => ({ ...prev, iaeaSyncLoading: true, iaeaError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/iaea/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Fallo al sincronizar ${source}`);
      }

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        iaeaSyncData: data,
        iaeaSyncLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        iaeaSyncLoading: false,
        iaeaError: error instanceof Error ? error.message : 'IAEA sync failed',
      }));
    }
  }, []);

  // === Local Query Handlers ===
  const handleLocalQuery = useCallback(async () => {
    if (!state.localQueryInput.trim()) return;
    setState((prev) => ({ ...prev, localLoading: true, localError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/local/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: state.localQueryInput,
          top_k: state.localTopK,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Error en consulta local`);
      }

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        localResults: data.results || [],
        localLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        localError: error instanceof Error ? error.message : 'Local query failed',
        localLoading: false,
      }));
    }
  }, [state.localQueryInput, state.localTopK]);

  // === Metrics Handlers ===
  const handleFetchMetrics = useCallback(async () => {
    setState((prev) => ({ ...prev, metricsLoading: true, metricsError: null }));
    try {
      const response = await fetch('/api/v1/knowledge/metrics');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Error al obtener métricas`);
      }
      const data = await response.json();
      setState((prev) => ({
        ...prev,
        metrics: data,
        metricsLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        metricsError: error instanceof Error ? error.message : 'Metrics fetch failed',
        metricsLoading: false,
      }));
    }
  }, []);

  return (
    <div className="h-full flex flex-col bg-[#0B0F19] text-slate-100 overflow-hidden">
      {/* Header Bar */}
      <div className="border-b border-white/[0.08] p-4 bg-[#0B0F19] shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-purple-500/20 text-purple-400">
                <Zap size={16} />
              </span>
              <h2 className="text-base font-semibold text-white tracking-wide">
                Knowledge Synthesizer
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-950/60 text-emerald-400 border border-emerald-800/40">
                Hybrid RAG + IAEA Nuclear
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Zero-egress local processing, thresholds adaptativos y scraping de publicaciones
              nucleares
            </p>
          </div>
          <CostTracker totalCost={state.totalCost} totalSavings={state.totalSavings} compact />
        </div>

        {/* Tab switcher */}
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <TabButton
              key={tab.id}
              id={tab.id}
              label={tab.label}
              icon={tab.icon}
              isActive={state.activeTab === tab.id}
              onClick={() => setState((prev) => ({ ...prev, activeTab: tab.id }))}
            />
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
        {state.activeTab === 'query' && (
          <QueryTab
            queryInput={state.queryInput}
            loading={state.queryLoading}
            result={state.ragResult}
            error={state.queryError}
            forceLLM={state.forceLLM}
            contextLimit={state.contextLimit}
            onQueryChange={(val) => setState((prev) => ({ ...prev, queryInput: val }))}
            onForceLLMChange={(val) => setState((prev) => ({ ...prev, forceLLM: val }))}
            onContextLimitChange={(val) => setState((prev) => ({ ...prev, contextLimit: val }))}
            onQuery={handleRAGQuery}
          />
        )}

        {state.activeTab === 'iaea' && (
          <IaeaTab
            category={state.iaeaCategory}
            loading={state.iaeaLoading}
            publications={state.iaeaPublications}
            protocols={state.iaeaProtocols}
            syncLoading={state.iaeaSyncLoading}
            syncData={state.iaeaSyncData}
            error={state.iaeaError}
            onCategoryChange={(val) => setState((prev) => ({ ...prev, iaeaCategory: val }))}
            onScrap={handleIaeaScrap}
            onProtocols={handleIaeaProtocols}
            onSync={handleIaeaSync}
          />
        )}

        {state.activeTab === 'local' && (
          <LocalTab
            queryInput={state.localQueryInput}
            loading={state.localLoading}
            results={state.localResults}
            error={state.localError}
            topK={state.localTopK}
            onQueryChange={(val) => setState((prev) => ({ ...prev, localQueryInput: val }))}
            onTopKChange={(val) => setState((prev) => ({ ...prev, localTopK: val }))}
            onQuery={handleLocalQuery}
          />
        )}

        {state.activeTab === 'metrics' && (
          <MetricsTab
            loading={state.metricsLoading}
            metrics={state.metrics}
            error={state.metricsError}
            onRefresh={handleFetchMetrics}
          />
        )}

        {state.activeTab === 'graph' && (
          <KnowledgeGraph
            publications={state.iaeaPublications}
            protocols={state.iaeaProtocols}
            category={state.iaeaCategory}
          />
        )}
      </div>
    </div>
  );
}

// === Subcomponent: Query Tab ===
function QueryTab({
  queryInput,
  loading,
  result,
  error,
  forceLLM,
  contextLimit,
  onQueryChange,
  onForceLLMChange,
  onContextLimitChange,
  onQuery,
}: {
  queryInput: string;
  loading: boolean;
  result: RAGProcessingResult | null;
  error: string | null;
  forceLLM: boolean;
  contextLimit: number;
  onQueryChange: (val: string) => void;
  onForceLLMChange: (val: boolean) => void;
  onContextLimitChange: (val: number) => void;
  onQuery: () => void;
}) {
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <label
          className="block text-xs font-medium text-slate-300"
          htmlFor="fld-query-para-hybrid-rag-synthesi"
        >
          Query para Hybrid RAG Synthesis:
        </label>
        <textarea
          id="fld-query-para-hybrid-rag-synthesi"
          value={queryInput}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Escriba su consulta científica, nuclear o de seguridad..."
          className="w-full h-24 bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-purple-500 font-mono resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={forceLLM}
                onChange={(e) => onForceLLMChange(e.target.checked)}
                className="rounded bg-slate-800 border-slate-700 text-purple-600 focus:ring-0"
              />
              <span>Force LLM fallback</span>
            </label>
            <div className="flex items-center gap-2 text-slate-400">
              <span>Top-k Chunks:</span>
              <input
                type="number"
                min={1}
                max={20}
                value={contextLimit}
                onChange={(e) => onContextLimitChange(parseInt(e.target.value) || 5)}
                className="w-12 bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-white font-mono"
              />
            </div>
          </div>

          <button
            onClick={onQuery}
            disabled={loading || !queryInput.trim()}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg transition text-xs font-semibold flex items-center gap-2 shadow-lg shadow-purple-600/20 cursor-pointer"
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
                <span>Procesando...</span>
              </>
            ) : (
              <>
                <Play size={14} />
                <span>Procesar con Hybrid RAG</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && <ErrorAlert message={error} onRetry={onQuery} />}
      {loading && <LoadingSpinner />}

      {result && !loading && (
        <div className="space-y-4">
          {/* Response Box */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                <FileText size={14} />
                Respuesta Sintetizada
              </h4>
              <span className="text-[10px] font-mono text-slate-500">ID: {result.request_id}</span>
            </div>
            <p className="text-slate-200 text-xs leading-relaxed whitespace-pre-wrap font-sans bg-slate-950/60 p-3 rounded-lg border border-slate-800/60">
              {result.final_response}
            </p>
          </div>

          {/* Processing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
              <h4 className="text-xs font-semibold text-white mb-3">Ruta de Procesamiento</h4>
              <ProcessingPathVisualizer
                path={result.processing_path}
                breakdown={result.breakdown}
              />
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
              <h4 className="text-xs font-semibold text-white mb-3">Eficiencia y Ahorros</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Costo Ejecución:</span>
                  <span className="font-mono text-slate-200">${result.cost_usd.toFixed(6)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Ahorro Estimado:</span>
                  <span className="font-mono text-emerald-400">
                    ${result.savings_usd.toFixed(6)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span className="text-slate-400">Latencia Total:</span>
                  <span className="font-mono text-slate-200">
                    {(result.total_latency_us / 1000).toFixed(2)} ms ({result.total_latency_us} μs)
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Confianza:</span>
                  <span className="font-mono text-purple-300">
                    {(result.confidence * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// === Subcomponent: IAEA Tab ===
function IaeaTab({
  category,
  loading,
  publications,
  protocols,
  syncLoading,
  syncData,
  error,
  onCategoryChange,
  onScrap,
  onProtocols,
  onSync,
}: {
  category: string;
  loading: boolean;
  publications: IaeaPublication[];
  protocols: NuclearProtocol[];
  syncLoading: boolean;
  syncData: { status: string; records_synced: number; next_sync: string } | null;
  error: string | null;
  onCategoryChange: (val: string) => void;
  onScrap: () => void;
  onProtocols: () => void;
  onSync: (source: string) => void;
}) {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Category selector & Actions */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-300 font-medium" htmlFor="fld-categoria-nuclear">
            Categoría Nuclear:
          </label>
          <select
            id="fld-categoria-nuclear"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 font-medium"
          >
            {IAEA_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onScrap}
            disabled={loading}
            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg transition text-xs font-semibold cursor-pointer"
          >
            {loading ? 'Extrayendo...' : 'Scrap Publications'}
          </button>
          <button
            onClick={onProtocols}
            disabled={loading}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition text-xs font-semibold cursor-pointer"
          >
            {loading ? 'Extrayendo...' : 'Extract Protocols'}
          </button>
        </div>
      </div>

      {error && <ErrorAlert message={error} />}

      {/* Publications List */}
      {publications.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-slate-300 flex items-center justify-between">
            <span>Publicaciones IAEA ({publications.length})</span>
            <span className="text-[10px] text-slate-500">Isotopic data & protocols</span>
          </h4>
          <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
            {publications.map((pub, idx) => (
              <div
                key={pub.publication_id || idx}
                className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <h5 className="font-semibold text-white">{pub.title}</h5>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-950/60 text-purple-300 border border-purple-800/40 shrink-0">
                    {pub.nuclear_category}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{pub.authors.join(', ')}</p>
                {pub.isotopic_data && (
                  <div className="flex items-center gap-3 text-[11px] text-emerald-400 font-mono bg-slate-950/60 p-2 rounded border border-slate-800/60">
                    <span>Elementos: {pub.isotopic_data.elements.join(', ')}</span>
                    <span>•</span>
                    <span>Calidad: {(pub.isotopic_data.data_quality_score * 100).toFixed(0)}%</span>
                  </div>
                )}
                <div className="text-[10px] text-slate-500 flex items-center justify-between">
                  <span>Confianza: {(pub.confidence_score * 100).toFixed(0)}%</span>
                  <span>ID: {pub.publication_id}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Protocols List */}
      {protocols.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-slate-300">
            Protocolos Nucleares ({protocols.length})
          </h4>
          <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
            {protocols.map((proto, idx) => (
              <div
                key={proto.protocol_id || idx}
                className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{proto.name}</span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    Efectividad: {(proto.effectiveness_score * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">{proto.description}</p>
                {proto.implementation_steps?.length > 0 && (
                  <div className="text-[10px] text-slate-400 space-y-0.5">
                    <span className="text-slate-500">Pasos de implementación:</span>
                    <ul className="list-disc list-inside space-y-0.5 pl-1">
                      {proto.implementation_steps.map((st, sidx) => (
                        <li key={sidx}>{st}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Database Sync Controls */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <h4 className="text-xs font-semibold text-white">Sincronización con Bases IAEA</h4>
        <p className="text-xs text-slate-400">
          Sincronice publicaciones y tablas neutrónicas oficiales con los repositorios
          internacionales:
        </p>
        <div className="flex flex-wrap gap-2">
          {['ENDF', 'NNDC', 'INIS'].map((source) => (
            <button
              key={source}
              onClick={() => onSync(source)}
              disabled={syncLoading}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-lg text-xs font-medium transition cursor-pointer"
            >
              {syncLoading ? 'Sincronizando...' : `Sync ${source}`}
            </button>
          ))}
        </div>

        {syncData && (
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs font-mono grid grid-cols-3 gap-2">
            <div>
              <span className="text-slate-500 block">Status:</span>
              <span className="text-emerald-400 font-semibold">{syncData.status}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Registros:</span>
              <span className="text-white">{syncData.records_synced}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Próxima Sync:</span>
              <span className="text-slate-400">
                {new Date(syncData.next_sync).toLocaleTimeString()}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// === Subcomponent: Local Knowledge Base Tab ===
function LocalTab({
  queryInput,
  loading,
  results,
  error,
  topK,
  onQueryChange,
  onTopKChange,
  onQuery,
}: {
  queryInput: string;
  loading: boolean;
  results: LocalSearchResult[];
  error: string | null;
  topK: number;
  onQueryChange: (val: string) => void;
  onTopKChange: (val: number) => void;
  onQuery: () => void;
}) {
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <label
          className="block text-xs font-medium text-slate-300"
          htmlFor="fld-busqueda-semantica-en-local-kn"
        >
          Búsqueda Semántica en Local Knowledge Base (SQLite + Embeddings):
        </label>
        <textarea
          id="fld-busqueda-semantica-en-local-kn"
          value={queryInput}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar patrones y conocimiento local..."
          className="w-full h-20 bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-purple-500 font-mono resize-none"
        />

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Top-K Resultados:
            <input
              type="number"
              min={1}
              max={50}
              value={topK}
              onChange={(e) => onTopKChange(parseInt(e.target.value) || 10)}
              className="w-14 bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-white font-mono"
            />
          </label>

          <button
            onClick={onQuery}
            disabled={loading || !queryInput.trim()}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg transition text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
                <span>Buscando...</span>
              </>
            ) : (
              <>
                <Search size={14} />
                <span>Buscar en KB</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && <ErrorAlert message={error} onRetry={onQuery} />}
      {loading && <LoadingSpinner />}

      {results.length > 0 && !loading && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-300">
            Resultados Semánticos ({results.length})
          </h4>
          <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
            {results.map((res, idx) => (
              <div
                key={res.chunk_id || idx}
                className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-purple-400 text-[11px]">
                    {(res.similarity * 100).toFixed(1)}% similitud
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">{res.chunk_id}</span>
                </div>
                <p className="text-slate-300 text-xs font-sans">{res.content}</p>
                <div className="text-[10px] text-slate-500">Fuente: {res.source_document}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// === Subcomponent: Metrics Tab ===
function MetricsTab({
  loading,
  metrics,
  error,
  onRefresh,
}: {
  loading: boolean;
  metrics: KnowledgeMetrics | null;
  error: string | null;
  onRefresh: () => void;
}) {
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} onRetry={onRefresh} />;
  if (!metrics) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-400 text-xs mb-3">No hay métricas disponibles en este momento.</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-medium cursor-pointer"
        >
          Cargar Métricas
        </button>
      </div>
    );
  }

  const total = Math.max(1, metrics.total_queries_processed);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 block mb-1">
            Total Queries
          </span>
          <span className="text-xl font-mono font-bold text-white">
            {metrics.total_queries_processed}
          </span>
        </div>
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 block mb-1">
            Costo Total
          </span>
          <span className="text-xl font-mono font-bold text-slate-200">
            ${metrics.total_cost_usd.toFixed(4)}
          </span>
        </div>
        <div className="bg-emerald-950/20 border border-emerald-900/40 rounded-xl p-3">
          <span className="text-[10px] uppercase tracking-wider text-emerald-400/80 block mb-1">
            Ahorro Total
          </span>
          <span className="text-xl font-mono font-bold text-emerald-400">
            ${metrics.total_savings_usd.toFixed(4)}
          </span>
        </div>
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 block mb-1">
            Latencia Promedio
          </span>
          <span className="text-xl font-mono font-bold text-purple-300">
            {metrics.avg_latency_ms.toFixed(2)} ms
          </span>
        </div>
      </div>

      {/* Accuracy Breakdown */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
        <h4 className="text-xs font-semibold text-white mb-3 flex items-center gap-2">
          <ShieldCheck size={14} className="text-emerald-400" />
          Accuracy & F1 Metrics
        </h4>
        <div className="grid grid-cols-3 gap-4 text-xs font-mono">
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
            <span className="text-slate-500 block text-[10px]">Precisión</span>
            <span className="text-base text-white font-bold">
              {(metrics.accuracy_metrics.precision * 100).toFixed(1)}%
            </span>
          </div>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
            <span className="text-slate-500 block text-[10px]">Recall</span>
            <span className="text-base text-white font-bold">
              {(metrics.accuracy_metrics.recall * 100).toFixed(1)}%
            </span>
          </div>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
            <span className="text-slate-500 block text-[10px]">F1 Score</span>
            <span className="text-base text-purple-400 font-bold">
              {(metrics.accuracy_metrics.f1_score * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      {/* Path Distribution */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <h4 className="text-xs font-semibold text-white">Distribución de Rutas de Procesamiento</h4>
        <div className="space-y-2 text-xs">
          <div>
            <div className="flex justify-between mb-1 text-slate-400">
              <span>Local Only (&lt;50μs)</span>
              <span className="font-mono">{metrics.path_distribution.local_only}</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5">
              <div
                className="bg-emerald-500 h-1.5 rounded-full"
                style={{ width: `${(metrics.path_distribution.local_only / total) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1 text-slate-400">
              <span>Local With Context</span>
              <span className="font-mono">{metrics.path_distribution.local_with_context}</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5">
              <div
                className="bg-blue-500 h-1.5 rounded-full"
                style={{
                  width: `${(metrics.path_distribution.local_with_context / total) * 100}%`,
                }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1 text-slate-400">
              <span>Local With LLM</span>
              <span className="font-mono">{metrics.path_distribution.local_with_llm}</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5">
              <div
                className="bg-purple-500 h-1.5 rounded-full"
                style={{ width: `${(metrics.path_distribution.local_with_llm / total) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1 text-slate-400">
              <span>Hybrid Cascade</span>
              <span className="font-mono">{metrics.path_distribution.hybrid_cascade}</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5">
              <div
                className="bg-pink-500 h-1.5 rounded-full"
                style={{ width: `${(metrics.path_distribution.hybrid_cascade / total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={onRefresh}
        className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
      >
        <RefreshCw size={14} />
        <span>Actualizar Métricas</span>
      </button>
    </div>
  );
}

export default KnowledgeSynthesizerPanel;
