/**
 * Relevance-Based Panel Ordering
 *
 * Dynamically orders IDE panels based on user context, recent usage,
 * and predicted relevance using machine learning signals.
 */

'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';

export interface PanelContext {
  currentFile?: string;
  currentLanguage?: string;
  gitBranch?: string;
  taskType?: 'coding' | 'debugging' | 'testing' | 'documentation' | 'refactoring' | 'monitoring';
  timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'night';
  recentErrors?: string[];
  recentCommands?: string[];
}

export interface PanelMetadata {
  id: string;
  name: string;
  category: 'development' | 'testing' | 'analysis' | 'ai' | 'monitoring' | 'workflow';
  basePriority: number; // 0-100
  relevantLanguages: string[];
  relevantTaskTypes: PanelContext['taskType'][];
  relevanceSignals: {
    filePatterns?: string[];
    gitBranches?: string[];
    errorPatterns?: string[];
    commandPatterns?: string[];
  };
}

export interface PanelScore {
  panelId: string;
  score: number;
  factors: {
    contextMatch: number;
    usageFrequency: number;
    timeDecay: number;
    taskRelevance: number;
  };
}

const DEFAULT_PANELS: PanelMetadata[] = [
  {
    id: 'predictions',
    name: 'Predictions',
    category: 'ai',
    basePriority: 80,
    relevantLanguages: ['typescript', 'javascript', 'rust', 'python'],
    relevantTaskTypes: ['coding', 'debugging'],
    relevanceSignals: {
      filePatterns: ['*.ts', '*.tsx', '*.js', '*.jsx', '*.rs'],
    },
  },
  {
    id: 'workflow-execution',
    name: 'Workflows',
    category: 'workflow',
    basePriority: 70,
    relevantLanguages: ['typescript', 'javascript'],
    relevantTaskTypes: ['coding', 'refactoring'],
    relevanceSignals: {
      commandPatterns: ['git', 'npm', 'cargo'],
    },
  },
  {
    id: 'metrics-dashboard',
    name: 'Metrics',
    category: 'monitoring',
    basePriority: 60,
    relevantLanguages: ['typescript', 'rust'],
    relevantTaskTypes: ['testing', 'debugging'],
    relevanceSignals: {
      errorPatterns: ['error', 'warning', 'fail'],
    },
  },
  {
    id: 'continuous-learning',
    name: 'Continuous Learning',
    category: 'ai',
    basePriority: 50,
    relevantLanguages: ['typescript', 'javascript', 'rust'],
    relevantTaskTypes: ['coding', 'documentation'],
    relevanceSignals: {
      filePatterns: ['*.ts', '*.js', '*.rs'],
    },
  },
  {
    id: 'voice-commands',
    name: 'Voice Commands',
    category: 'ai',
    basePriority: 40,
    relevantLanguages: ['typescript', 'javascript'],
    relevantTaskTypes: ['coding', 'debugging'],
    relevanceSignals: {
      commandPatterns: ['voice', 'speak', 'dictate'],
    },
  },
  {
    id: 'drp-status',
    name: 'DRP Status',
    category: 'monitoring',
    basePriority: 30,
    relevantLanguages: ['typescript', 'rust'],
    relevantTaskTypes: ['testing', 'monitoring'],
    relevanceSignals: {
      errorPatterns: ['drp', 'disaster', 'recovery'],
    },
  },
  {
    id: 'app-generator',
    name: 'App Generator',
    category: 'development',
    basePriority: 20,
    relevantLanguages: ['typescript', 'javascript'],
    relevantTaskTypes: ['coding', 'refactoring'],
    relevanceSignals: {
      commandPatterns: ['generate', 'create', 'scaffold'],
    },
  },
  {
    id: 'technical-debt',
    name: 'Technical Debt',
    category: 'analysis',
    basePriority: 25,
    relevantLanguages: ['typescript', 'javascript', 'rust'],
    relevantTaskTypes: ['refactoring', 'documentation'],
    relevanceSignals: {
      errorPatterns: ['todo', 'fixme', 'hack', 'deprecated'],
    },
  },
  {
    id: 'audio-recorder',
    name: 'Audio Recorder',
    category: 'development',
    basePriority: 15,
    relevantLanguages: ['typescript', 'javascript', 'rust'],
    relevantTaskTypes: ['coding', 'debugging'],
    relevanceSignals: {
      filePatterns: ['*.rs', '*.ts', '*.tsx'],
    },
  },
];

interface UseRelevanceBasedOrderingOptions {
  enabled?: boolean;
  panels?: PanelMetadata[];
  timeDecayHours?: number;
  usageWeight?: number;
  contextWeight?: number;
}

export function useRelevanceBasedOrdering(
  context: PanelContext = {},
  options: UseRelevanceBasedOrderingOptions = {}
) {
  const {
    enabled = true,
    panels = DEFAULT_PANELS,
    timeDecayHours = 24,
    usageWeight = 0.4,
    contextWeight = 0.6,
  } = options;

  const [panelScores, setPanelScores] = useState<PanelScore[]>([]);
  const [orderedPanels, setOrderedPanels] = useState<PanelMetadata[]>(panels);
  const [usageHistory, setUsageHistory] = useState<Map<string, number>>(new Map());
  // Orden manual definido por el usuario (drag & drop). Si existe, tiene
  // precedencia sobre el orden por relevencia hasta que se resetea.
  const [manualOrder, setManualOrder] = useState<string[] | null>(null);

  // Stable refs — prevent object identity churn from triggering useEffect on every render
  const contextRef = useRef(context);
  useEffect(() => {
    contextRef.current = context;
  });

  const panelsRef = useRef(panels);
  useEffect(() => {
    panelsRef.current = panels;
  });

  const orderedPanelsRef = useRef(orderedPanels);
  useEffect(() => {
    orderedPanelsRef.current = orderedPanels;
  });

  const manualOrderRef = useRef(manualOrder);
  useEffect(() => {
    manualOrderRef.current = manualOrder;
  });

  const usageHistoryRef = useRef(usageHistory);
  useEffect(() => {
    usageHistoryRef.current = usageHistory;
  });

  // Load usage history from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const stored = localStorage.getItem('panel-usage-history');
      if (stored) {
        const parsed = JSON.parse(stored);
        setUsageHistory(new Map(Object.entries(parsed)));
      }

      const storedOrder = localStorage.getItem('panel-manual-order');
      if (storedOrder) {
        const parsedOrder = JSON.parse(storedOrder);
        if (Array.isArray(parsedOrder) && parsedOrder.every((id) => typeof id === 'string')) {
          setManualOrder(parsedOrder);
        }
      }
    } catch (error) {
      console.error('Failed to load usage history:', error);
    }
  }, []);

  // Save usage history to localStorage
  const saveUsageHistory = useCallback((history: Map<string, number>) => {
    if (typeof window === 'undefined') return;

    try {
      const obj = Object.fromEntries(history);
      localStorage.setItem('panel-usage-history', JSON.stringify(obj));
    } catch (error) {
      console.error('Failed to save usage history:', error);
    }
  }, []);

  // Record panel usage
  const recordPanelUsage = useCallback(
    (panelId: string) => {
      const now = Date.now();
      const history = new Map(usageHistory);
      history.set(panelId, now);
      setUsageHistory(history);
      saveUsageHistory(history);
    },
    [usageHistory, saveUsageHistory]
  );

  // Calculate relevance score for a panel
  const calculatePanelScore = useCallback(
    (panel: PanelMetadata, ctx: PanelContext): PanelScore => {
      let contextMatch = 0;
      let usageFrequency = 0;
      let timeDecay = 1;
      let taskRelevance = 0;

      // Context match: language relevance
      if (ctx.currentLanguage && panel.relevantLanguages.includes(ctx.currentLanguage)) {
        contextMatch += 0.4;
      }

      // Context match: task type relevance
      if (ctx.taskType && panel.relevantTaskTypes.includes(ctx.taskType)) {
        contextMatch += 0.3;
      }

      // Context match: file patterns
      if (ctx.currentFile && panel.relevanceSignals.filePatterns) {
        const matchesPattern = panel.relevanceSignals.filePatterns.some((pattern) => {
          const regex = new RegExp(pattern.replace('*', '.*'));
          return regex.test(ctx.currentFile!);
        });
        if (matchesPattern) contextMatch += 0.2;
      }

      // Context match: error patterns
      if (ctx.recentErrors && panel.relevanceSignals.errorPatterns) {
        const matchesError = ctx.recentErrors.some((error) =>
          panel.relevanceSignals.errorPatterns!.some((pattern) =>
            error.toLowerCase().includes(pattern.toLowerCase())
          )
        );
        if (matchesError) contextMatch += 0.3;
      }

      // Usage frequency: recent access
      const lastAccess = usageHistoryRef.current.get(panel.id);
      if (lastAccess) {
        const hoursSinceAccess = (Date.now() - lastAccess) / (1000 * 60 * 60);
        usageFrequency = Math.max(0, 1 - hoursSinceAccess / timeDecayHours);
      }

      // Time decay: prefer recently used panels
      timeDecay = usageFrequency;

      // Task relevance: match task type
      if (ctx.taskType && panel.relevantTaskTypes.includes(ctx.taskType)) {
        taskRelevance = 1;
      }

      // Combine factors
      const combinedScore =
        (panel.basePriority / 100) * 0.3 +
        contextMatch * contextWeight +
        usageFrequency * usageWeight +
        taskRelevance * 0.2;

      return {
        panelId: panel.id,
        score: combinedScore,
        factors: {
          contextMatch,
          usageFrequency,
          timeDecay,
          taskRelevance,
        },
      };
    },
    [timeDecayHours, usageWeight, contextWeight]
  ); // usageHistory accessed via ref — stable

  // Calculate scores for all panels
  useEffect(() => {
    if (!enabled || !isFeatureEnabled('RELEVANCE_BASED_ORDERING')) {
      setOrderedPanels(panels);
      return;
    }

    const currentContext = contextRef.current;
    const currentPanels = panelsRef.current;

    const scores = currentPanels.map((panel) => calculatePanelScore(panel, currentContext));
    setPanelScores(scores);

    // Sort panels by score
    const sorted = [...currentPanels].sort((a, b) => {
      const scoreA = scores.find((s) => s.panelId === a.id)?.score ?? 0;
      const scoreB = scores.find((s) => s.panelId === b.id)?.score ?? 0;
      return scoreB - scoreA;
    });

    // El orden manual del usuario tiene precedencia sobre la relevancia.
    // Paneles nuevos que no estén en la lista manual van al final.
    const manual = manualOrderRef.current;
    if (manual && manual.length > 0) {
      const byId = new Map(sorted.map((p) => [p.id, p]));
      const ordered = manual
        .map((id) => byId.get(id))
        .filter((p): p is PanelMetadata => p !== undefined);
      const rest = sorted.filter((p) => !manual.includes(p.id));
      setOrderedPanels([...ordered, ...rest]);
    } else {
      setOrderedPanels(sorted);
    }
  }, [enabled, calculatePanelScore, manualOrder]); // context/panels read via stable refs — no infinite loop

  // Mover un panel a la posición de otro (drag & drop)
  const reorderPanels = useCallback((fromId: string, toId: string) => {
    const current = manualOrderRef.current ?? orderedPanelsRef.current.map((p) => p.id);
    const fromIdx = current.indexOf(fromId);
    const toIdx = current.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const next = [...current];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);

    manualOrderRef.current = next;
    setManualOrder(next);
    try {
      localStorage.setItem('panel-manual-order', JSON.stringify(next));
    } catch {
      // localStorage no disponible
    }
  }, []);

  // Mover un panel una posición arriba/abajo (botones de fallback)
  const movePanel = useCallback(
    (panelId: string, direction: 'up' | 'down') => {
      const current = manualOrderRef.current ?? orderedPanelsRef.current.map((p) => p.id);
      const idx = current.indexOf(panelId);
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (idx === -1 || target < 0 || target >= current.length) return;
      reorderPanels(panelId, current[target]);
    },
    [reorderPanels]
  );

  // Volver al orden automático por relevancia
  const resetPanelOrder = useCallback(() => {
    manualOrderRef.current = null;
    setManualOrder(null);
    try {
      localStorage.removeItem('panel-manual-order');
    } catch {
      // localStorage no disponible
    }
  }, []);

  return {
    orderedPanels,
    panelScores,
    recordPanelUsage,
    reorderPanels,
    movePanel,
    resetPanelOrder,
    isManualOrder: manualOrder !== null,
    isEnabled: enabled && isFeatureEnabled('RELEVANCE_BASED_ORDERING'),
  };
}

// Component to display panel order controls
interface PanelOrderControlsProps {
  panels: PanelMetadata[];
  scores: PanelScore[];
  onPanelMove: (panelId: string, direction: 'up' | 'down') => void;
  onPanelReorder?: (fromId: string, toId: string) => void;
  onResetOrder: () => void;
}

export function PanelOrderControls({
  panels,
  scores,
  onPanelMove,
  onPanelReorder,
  onResetOrder,
}: PanelOrderControlsProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  return (
    <div className="panel-order-controls">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700">
        <span className="text-xs text-slate-400">Panel Order (Relevance-Based)</span>
        <button onClick={onResetOrder} className="text-xs text-slate-400 hover:text-white">
          Reset
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto">
        {panels.map((panel, index) => {
          const score = scores.find((s) => s.panelId === panel.id);
          return (
            <div
              key={panel.id}
              draggable
              onDragStart={(e) => {
                setDraggedId(panel.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', panel.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropTargetId !== panel.id) setDropTargetId(panel.id);
              }}
              onDragLeave={() => {
                if (dropTargetId === panel.id) setDropTargetId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggedId && onPanelReorder) onPanelReorder(draggedId, panel.id);
                setDraggedId(null);
                setDropTargetId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDropTargetId(null);
              }}
              className={`flex items-center gap-2 px-3 py-2 border-b border-slate-800 cursor-grab active:cursor-grabbing ${
                draggedId === panel.id ? 'opacity-40' : ''
              } ${dropTargetId === panel.id ? 'ring-1 ring-inset ring-blue-400/60 bg-blue-500/10' : ''}`}
              title="Arrastrar para reordenar"
            >
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => onPanelMove(panel.id, 'up')}
                  disabled={index === 0}
                  className="text-xs text-slate-400 hover:text-white disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  onClick={() => onPanelMove(panel.id, 'down')}
                  disabled={index === panels.length - 1}
                  className="text-xs text-slate-400 hover:text-white disabled:opacity-30"
                >
                  ↓
                </button>
              </div>

              <div className="flex-1">
                <div className="text-sm text-slate-200">{panel.name}</div>
                <div className="text-xs text-slate-500">
                  Score: {score ? score.score.toFixed(2) : 'N/A'}
                </div>
              </div>

              {score && (
                <div className="text-xs text-slate-500">
                  <div>Context: {(score.factors.contextMatch * 100).toFixed(0)}%</div>
                  <div>Usage: {(score.factors.usageFrequency * 100).toFixed(0)}%</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
