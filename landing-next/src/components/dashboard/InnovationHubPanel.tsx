/**
 * InnovationHubPanel - Orquestador Central de 6 Motores de Innovación
 *
 * Motores:
 * 1. DIANA (Debt Intelligence & Automated Remediation Assistant)
 * 2. SPARK (Smart Performance & Auto-Recovery Kit)
 * 3. OMNI-TEST (Omni-Test Engine)
 * 4. NEXUS (Mesh Router)
 * 5. CHRONOS (Conflict Resolver)
 * 6. GUARDIAN (Security Auditor)
 *
 * Características:
 * - Tabs individuales por motor
 * - Orquestación en cadena (DIANA → SPARK → NEXUS)
 * - Recomendaciones predictivas (qué motor usar cuándo)
 * - Auto-ejecución basada en contexto
 * - Feedback loop entre motores
 * - Shortcuts intuitivos (Ctrl+K, Ctrl+Shift+D, etc.)
 * - Persistencia de estado en predictor
 */

'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  Zap,
  TestTube,
  Network,
  Clock,
  Shield,
  Sparkles,
  Play,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  TrendingUp,
  CheckCircle,
  XCircle,
  Pause,
  Settings,
  Command,
  Lightbulb,
  Activity,
  BarChart3,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { CommandPalette, useCommandPalette } from './CommandPalette';
import { InnovationFeedbackLoop } from './InnovationFeedbackLoop';
import { useDashboardState } from '@/hooks/useDashboardState';

// ============================================================================
// Types
// ============================================================================

export type InnovationEngine =
  | 'diana'
  | 'spark'
  | 'omni_test'
  | 'nexus'
  | 'chronos'
  | 'guardian';

export interface EngineStatus {
  engine: InnovationEngine;
  name: string;
  status: 'idle' | 'running' | 'success' | 'error';
  progress: number;
  last_run?: string;
  results?: any;
  error?: string;
  capabilities: string[];
}

export interface InnovationRecommendation {
  engine: InnovationEngine;
  reason: string;
  confidence: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  estimated_impact: string;
  auto_execute: boolean;
}

export interface OrchestrationChain {
  trigger_engine: InnovationEngine;
  chain: InnovationEngine[];
  context: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
}

// ============================================================================
// Engine Configuration
// ============================================================================

const ENGINE_CONFIG: Record<
  InnovationEngine,
  { name: string; icon: any; color: string; description: string; shortcut: string }
> = {
  diana: {
    name: 'DIANA',
    icon: AlertTriangle,
    color: 'text-red-500',
    description: 'Debt Intelligence & Automated Remediation',
    shortcut: 'Ctrl+Shift+D',
  },
  spark: {
    name: 'SPARK',
    icon: Zap,
    color: 'text-yellow-500',
    description: 'Smart Performance & Auto-Recovery',
    shortcut: 'Ctrl+Shift+S',
  },
  omni_test: {
    name: 'OMNI-TEST',
    icon: TestTube,
    color: 'text-blue-500',
    description: 'Omni-Test Engine',
    shortcut: 'Ctrl+Shift+T',
  },
  nexus: {
    name: 'NEXUS',
    icon: Network,
    color: 'text-purple-500',
    description: 'Mesh Router',
    shortcut: 'Ctrl+Shift+N',
  },
  chronos: {
    name: 'CHRONOS',
    icon: Clock,
    color: 'text-orange-500',
    description: 'Conflict Resolver',
    shortcut: 'Ctrl+Shift+C',
  },
  guardian: {
    name: 'GUARDIAN',
    icon: Shield,
    color: 'text-green-500',
    description: 'Security Auditor',
    shortcut: 'Ctrl+Shift+G',
  },
};

// ============================================================================
// Main Component
// ============================================================================

interface InnovationHubPanelProps {
  compact?: boolean;
  autoRun?: boolean;
}

export function InnovationHubPanel({ compact = false, autoRun = false }: InnovationHubPanelProps) {
  const [activeTab, setActiveTab] = useState<InnovationEngine>('diana');
  const [engines, setEngines] = useState<Record<InnovationEngine, EngineStatus>>({
    diana: { engine: 'diana', name: 'DIANA', status: 'idle', progress: 0, capabilities: [] },
    spark: { engine: 'spark', name: 'SPARK', status: 'idle', progress: 0, capabilities: [] },
    omni_test: { engine: 'omni_test', name: 'OMNI-TEST', status: 'idle', progress: 0, capabilities: [] },
    nexus: { engine: 'nexus', name: 'NEXUS', status: 'idle', progress: 0, capabilities: [] },
    chronos: { engine: 'chronos', name: 'CHRONOS', status: 'idle', progress: 0, capabilities: [] },
    guardian: { engine: 'guardian', name: 'GUARDIAN', status: 'idle', progress: 0, capabilities: [] },
  });
  const [recommendations, setRecommendations] = useState<InnovationRecommendation[]>([]);
  const [orchestrationChain, setOrchestrationChain] = useState<OrchestrationChain | null>(null);
  const [isRunningChain, setIsRunningChain] = useState(false);
  const [showRecommendations, setShowRecommendations] = useState(true);

  // Dashboard state integration
  const { recordEngineUsage, recordCommand, recordUsageHour, state: dashboardState } =
    useDashboardState();

  // ============================================================================
  // API Integration
  // ============================================================================

  const runEngine = useCallback(async (engine: InnovationEngine) => {
    setEngines((prev) => ({
      ...prev,
      [engine]: { ...prev[engine], status: 'running', progress: 0 },
    }));

    // Record engine usage in predictor
    recordEngineUsage(engine);
    recordUsageHour();

    try {
      const res = await authenticatedFetch(`/api/v1/predictions/${engine}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auto_execute: true }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();

      setEngines((prev) => ({
        ...prev,
        [engine]: {
          ...prev[engine],
          status: 'success',
          progress: 100,
          results: data,
          last_run: new Date().toISOString(),
        },
      }));

      // Trigger orchestration chain if successful
      if (data.orchestration_chain) {
        handleOrchestration(data.orchestration_chain);
      }
    } catch (error) {
      setEngines((prev) => ({
        ...prev,
        [engine]: {
          ...prev[engine],
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      }));
    }
  }, [recordEngineUsage, recordUsageHour]);

  // Command Palette integration
  const { isOpen: isCommandPaletteOpen, close: closeCommandPalette, toggle: toggleCommandPalette } =
    useCommandPalette(runEngine);

  const fetchEngineStatus = useCallback(async (engine: InnovationEngine) => {
    try {
      const res = await authenticatedFetch(`/api/v1/predictions/${engine}/health`);
      if (!res.ok) {
        // If health endpoint fails, set status to idle
        setEngines((prev) => ({
          ...prev,
          [engine]: {
            ...prev[engine],
            status: 'idle',
            capabilities: [],
          },
        }));
        return;
      }
      const data = await res.json();
      setEngines((prev) => ({
        ...prev,
        [engine]: {
          ...prev[engine],
          status: data.status || 'idle',
          last_run: data.last_run,
          capabilities: data.capabilities || [],
        },
      }));
    } catch (error) {
      console.error(`[InnovationHub] Failed to fetch ${engine} status:`, error);
      // Graceful degradation: set to idle on error
      setEngines((prev) => ({
        ...prev,
        [engine]: {
          ...prev[engine],
          status: 'idle',
          capabilities: [],
        },
      }));
    }
  }, []);

  // ============================================================================
  // Orchestration Logic
  // ============================================================================

  const handleOrchestration = useCallback(async (chain: OrchestrationChain) => {
    setOrchestrationChain(chain);
    setIsRunningChain(true);

    for (const engine of chain.chain) {
      await runEngine(engine);
      setOrchestrationChain((prev) =>
        prev ? { ...prev, status: 'running' } : null
      );
    }

    setOrchestrationChain((prev) =>
      prev ? { ...prev, status: 'completed' } : null
    );
    setIsRunningChain(false);
  }, [runEngine]);

  const fetchRecommendations = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/predictions/recommendations');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setRecommendations(data.recommendations || []);
    } catch (error) {
      console.error('[InnovationHub] Failed to fetch recommendations:', error);
    }
  }, []);

  const runOrchestrationChain = useCallback(
    async (triggerEngine: InnovationEngine) => {
      const chain: OrchestrationChain = {
        trigger_engine: triggerEngine,
        chain: getOrchestrationChain(triggerEngine),
        context: 'manual',
        status: 'pending',
      };
      await handleOrchestration(chain);
    },
    [handleOrchestration]
  );

  // ============================================================================
  // Keyboard Shortcuts
  // ============================================================================

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+[D|S|T|N|C|G]: Run specific engine
      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        const keyMap: Record<string, InnovationEngine> = {
          d: 'diana',
          s: 'spark',
          t: 'omni_test',
          n: 'nexus',
          c: 'chronos',
          g: 'guardian',
        };

        if (keyMap[e.key.toLowerCase()]) {
          e.preventDefault();
          setActiveTab(keyMap[e.key.toLowerCase()]);
          runEngine(keyMap[e.key.toLowerCase()]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runEngine]);

  // ============================================================================
  // Initial Load & Auto-refresh
  // ============================================================================

  useEffect(() => {
    // Fetch initial status for all engines
    Object.keys(engines).forEach((engine) => {
      fetchEngineStatus(engine as InnovationEngine);
    });

    // Fetch recommendations
    fetchRecommendations();

    // Auto-refresh every 30 seconds
    const interval = setInterval(() => {
      Object.keys(engines).forEach((engine) => {
        fetchEngineStatus(engine as InnovationEngine);
      });
      fetchRecommendations();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchEngineStatus, fetchRecommendations]);

  // ============================================================================
  // Auto-run on mount (if enabled)
  // ============================================================================

  useEffect(() => {
    if (autoRun && recommendations.length > 0) {
      const autoRunRecommendation = recommendations.find((r) => r.auto_execute);
      if (autoRunRecommendation) {
        runEngine(autoRunRecommendation.engine);
      }
    }
  }, [autoRun, recommendations, runEngine]);

  // ============================================================================
  // Render
  // ============================================================================

  if (compact) {
    return <CompactInnovationHub engines={engines} onRun={runEngine} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Sparkles className="h-6 w-6 text-purple-500" />
          <div>
            <h2 className="text-xl font-bold">Innovation Hub</h2>
            <p className="text-sm text-muted-foreground">
              6 motores de innovación orquestados
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleCommandPalette}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border hover:bg-accent transition-colors"
            title="Ctrl+K"
          >
            <Command className="h-4 w-4" />
            <span className="text-sm">Comandos</span>
          </button>
          <button
            onClick={() => {
              Object.keys(engines).forEach((engine) => {
                fetchEngineStatus(engine as InnovationEngine);
              });
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border hover:bg-accent transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="text-sm">Refresh</span>
          </button>
        </div>
      </div>

      {/* Recommendations Panel */}
      {showRecommendations && recommendations.length > 0 && (
        <div className="bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb className="h-5 w-5 text-yellow-500" />
            <h3 className="font-semibold">Recomendaciones Predictivas</h3>
          </div>
          <div className="space-y-2">
            {recommendations.map((rec, idx) => {
              const config = ENGINE_CONFIG[rec.engine];
              const Icon = config.icon;
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 bg-background/50 rounded-lg border"
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-5 w-5 ${config.color}`} />
                    <div>
                      <p className="font-medium">{config.name}</p>
                      <p className="text-sm text-muted-foreground">{rec.reason}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs px-2 py-1 rounded-full bg-primary/10 text-primary">
                      {rec.confidence}% confianza
                    </span>
                    <button
                      onClick={() => runEngine(rec.engine)}
                      className="flex items-center gap-2 px-3 py-1 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
                    >
                      <Play className="h-4 w-4" />
                      Ejecutar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Orchestration Chain Status */}
      {orchestrationChain && (
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="h-5 w-5 text-blue-500" />
            <h3 className="font-semibold">Cadena de Orquestación</h3>
            <span className="text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-200">
              {orchestrationChain.status}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {orchestrationChain.chain.map((engine, idx) => {
              const config = ENGINE_CONFIG[engine];
              const Icon = config.icon;
              const status = engines[engine].status;
              return (
                <React.Fragment key={engine}>
                  <div className="flex items-center gap-2 px-3 py-2 bg-background rounded-lg border">
                    <Icon className={`h-4 w-4 ${config.color}`} />
                    <span className="text-sm font-medium">{config.name}</span>
                    {status === 'success' && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                    {status === 'error' && (
                      <XCircle className="h-4 w-4 text-red-500" />
                    )}
                    {status === 'running' && (
                      <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />
                    )}
                  </div>
                  {idx < orchestrationChain.chain.length - 1 && (
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Engine Tabs */}
      <div className="border rounded-lg overflow-hidden">
        {/* Tab Headers */}
        <div className="flex border-b">
          {(Object.keys(ENGINE_CONFIG) as InnovationEngine[]).map((engine) => {
            const config = ENGINE_CONFIG[engine];
            const Icon = config.icon;
            const status = engines[engine].status;
            const isActive = activeTab === engine;

            return (
              <button
                key={engine}
                onClick={() => setActiveTab(engine)}
                className={`flex items-center gap-2 px-4 py-3 border-r transition-colors ${
                  isActive
                    ? 'bg-accent border-accent-foreground'
                    : 'hover:bg-accent/50'
                }`}
              >
                <Icon className={`h-4 w-4 ${config.color}`} />
                <span className="text-sm font-medium">{config.name}</span>
                {status === 'running' && (
                  <RefreshCw className="h-3 w-3 text-blue-500 animate-spin" />
                )}
                {status === 'success' && (
                  <CheckCircle className="h-3 w-3 text-green-500" />
                )}
                {status === 'error' && (
                  <XCircle className="h-3 w-3 text-red-500" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          <EnginePanel
            engine={activeTab}
            status={engines[activeTab]}
            onRun={() => runEngine(activeTab)}
            onOrchestrate={() => runOrchestrationChain(activeTab)}
            onClearResults={() => setEngines((prev: Record<InnovationEngine, EngineStatus>) => ({
              ...prev,
              [activeTab]: { ...prev[activeTab], results: undefined },
            }))}
          />
        </div>
      </div>

      {/* Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={closeCommandPalette}
        onRunEngine={runEngine}
      />
    </div>
  );
}

// ============================================================================
// Sub-components
// ============================================================================

function EnginePanel({
  engine,
  status,
  onRun,
  onOrchestrate,
  onClearResults,
}: {
  engine: InnovationEngine;
  status: EngineStatus;
  onRun: () => void;
  onOrchestrate: () => void;
  onClearResults: () => void;
}) {
  const config = ENGINE_CONFIG[engine];
  const Icon = config.icon;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-lg bg-${config.color.split('-')[1]}-500/10`}>
            <Icon className={`h-6 w-6 ${config.color}`} />
          </div>
          <div>
            <h3 className="text-lg font-semibold">{config.name}</h3>
            <p className="text-sm text-muted-foreground">{config.description}</p>
            <div className="flex items-center gap-2 mt-2">
              <kbd className="px-2 py-1 text-xs bg-muted rounded border">
                {config.shortcut}
              </kbd>
              <span className="text-xs text-muted-foreground">
                Última ejecución: {status.last_run ? new Date(status.last_run).toLocaleString() : 'Nunca'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRun}
            disabled={status.status === 'running'}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {status.status === 'running' ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Ejecutando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Ejecutar
              </>
            )}
          </button>
          <button
            onClick={onOrchestrate}
            disabled={status.status === 'running'}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-accent transition-colors disabled:opacity-50"
            title="Ejecutar cadena de orquestación"
          >
            <TrendingUp className="h-4 w-4" />
            Orquestar
          </button>
        </div>
      </div>

      {/* Status Indicator */}
      <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg">
        {status.status === 'idle' && (
          <Pause className="h-4 w-4 text-muted-foreground" />
        )}
        {status.status === 'running' && (
          <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />
        )}
        {status.status === 'success' && (
          <CheckCircle className="h-4 w-4 text-green-500" />
        )}
        {status.status === 'error' && (
          <XCircle className="h-4 w-4 text-red-500" />
        )}
        <span className="text-sm font-medium capitalize">{status.status}</span>
        {status.error && (
          <span className="text-sm text-red-500 ml-2">{status.error}</span>
        )}
      </div>

      {/* Capabilities */}
      {status.capabilities.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold mb-2">Capacidades</h4>
          <div className="flex flex-wrap gap-2">
            {status.capabilities.map((cap, idx) => (
              <span
                key={idx}
                className="px-2 py-1 text-xs bg-primary/10 text-primary rounded-full"
              >
                {cap}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {status.results && (
        <div>
          <h4 className="text-sm font-semibold mb-2">Resultados</h4>
          <pre className="p-4 bg-muted rounded-lg text-xs overflow-auto max-h-64">
            {JSON.stringify(status.results, null, 2)}
          </pre>

          {/* Feedback Loop */}
          <InnovationFeedbackLoop
            engine={status.engine}
            results={status.results}
            onClose={onClearResults}
          />
        </div>
      )}
    </div>
  );
}

function CompactInnovationHub({
  engines,
  onRun,
}: {
  engines: Record<InnovationEngine, EngineStatus>;
  onRun: (engine: InnovationEngine) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {(Object.keys(engines) as InnovationEngine[]).map((engine) => {
        const config = ENGINE_CONFIG[engine];
        const Icon = config.icon;
        const status = engines[engine].status;

        return (
          <button
            key={engine}
            onClick={() => onRun(engine)}
            className={`p-2 rounded-lg border hover:bg-accent transition-colors ${
              status === 'running' ? 'border-blue-500' : ''
            }`}
            title={`${config.name} (${config.shortcut})`}
          >
            <Icon className={`h-4 w-4 ${config.color}`} />
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

function getOrchestrationChain(triggerEngine: InnovationEngine): InnovationEngine[] {
  // Define orchestration chains based on trigger engine
  const chains: Record<InnovationEngine, InnovationEngine[]> = {
    diana: ['diana', 'spark', 'nexus'], // Debt → Performance → Routing
    spark: ['spark', 'nexus', 'chronos'], // Performance → Routing → Conflicts
    omni_test: ['omni_test', 'guardian'], // Tests → Security
    nexus: ['nexus', 'chronos'], // Routing → Conflicts
    chronos: ['chronos', 'guardian'], // Conflicts → Security
    guardian: ['guardian'], // Security only
  };

  return chains[triggerEngine] || [triggerEngine];
}
