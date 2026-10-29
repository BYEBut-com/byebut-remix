/**
 * useOrchestrationChain - Hook de auto-ejecución orquestada entre motores
 *
 * Cadenas de ejecución predefinidas:
 * - DIANA → SPARK → NEXUS: Debt detection → Performance optimization → Routing
 * - SPARK → NEXUS → CHRONOS: Performance → Routing → Conflict resolution
 * - OMNI-TEST → GUARDIAN: Tests → Security audit
 * - NEXUS → CHRONOS: Routing → Conflict resolution
 * - CHRONOS → GUARDIAN: Conflicts → Security audit
 *
 * El hook automáticamente:
 * 1. Ejecuta el motor inicial
 * 2. Espera resultados
 * 3. Pasa el contexto al siguiente motor
 * 4. Continúa hasta completar la cadena
 * 5. Reporta estado y métricas
 */

'use client';

import { useState, useCallback, useRef } from 'react';
import { authenticatedFetch } from '@/lib/api';
import type { InnovationEngine } from '@/components/dashboard/InnovationHubPanel';

export interface OrchestrationStep {
  engine: InnovationEngine;
  status: 'pending' | 'running' | 'success' | 'error';
  results?: any;
  error?: string;
  started_at?: string;
  completed_at?: string;
}

export interface OrchestrationChain {
  id: string;
  trigger_engine: InnovationEngine;
  chain: InnovationEngine[];
  steps: OrchestrationStep[];
  context: any;
  status: 'pending' | 'running' | 'completed' | 'failed';
  started_at: string;
  completed_at?: string;
  total_duration_ms?: number;
}

export type OrchestrationChainType =
  | 'debt_to_routing'
  | 'performance_to_security'
  | 'test_to_security'
  | 'routing_to_security'
  | 'conflict_to_security'
  | 'custom';

// ============================================================================
// Chain Definitions
// ============================================================================

const ORCHESTRATION_CHAINS: Record<
  OrchestrationChainType,
  { engines: InnovationEngine[]; description: string }
> = {
  debt_to_routing: {
    engines: ['diana', 'spark', 'nexus'],
    description: 'Debt detection → Performance optimization → Routing',
  },
  performance_to_security: {
    engines: ['spark', 'nexus', 'chronos'],
    description: 'Performance → Routing → Conflict resolution',
  },
  test_to_security: {
    engines: ['omni_test', 'guardian'],
    description: 'Tests → Security audit',
  },
  routing_to_security: {
    engines: ['nexus', 'chronos'],
    description: 'Routing → Conflict resolution',
  },
  conflict_to_security: {
    engines: ['chronos', 'guardian'],
    description: 'Conflicts → Security audit',
  },
  custom: {
    engines: [],
    description: 'Custom chain',
  },
};

// ============================================================================
// Main Hook
// ============================================================================

export function useOrchestrationChain() {
  const [currentChain, setCurrentChain] = useState<OrchestrationChain | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [history, setHistory] = useState<OrchestrationChain[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Ejecutar una cadena de orquestación
   */
  const runChain = useCallback(
    async (
      chainType: OrchestrationChainType,
      context: any = {},
      customEngines?: InnovationEngine[]
    ) => {
      const engines =
        chainType === 'custom' && customEngines
          ? customEngines
          : ORCHESTRATION_CHAINS[chainType].engines;

      if (engines.length === 0) {
        console.error('[OrchestrationChain] No engines to run');
        return;
      }

      // Cancel any running chain
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      setIsRunning(true);

      const chainId = `chain-${Date.now()}`;
      const startTime = Date.now();

      const newChain: OrchestrationChain = {
        id: chainId,
        trigger_engine: engines[0],
        chain: engines,
        steps: engines.map((engine) => ({
          engine,
          status: 'pending',
        })),
        context,
        status: 'running',
        started_at: new Date().toISOString(),
      };

      setCurrentChain(newChain);

      try {
        // Execute each engine in sequence
        for (let i = 0; i < engines.length; i++) {
          const engine = engines[i];

          if (abortControllerRef.current.signal.aborted) {
            throw new Error('Chain aborted');
          }

          // Update step status to running
          setCurrentChain((prev) => {
            if (!prev) return prev;
            const newSteps = [...prev.steps];
            newSteps[i] = {
              ...newSteps[i],
              status: 'running',
              started_at: new Date().toISOString(),
            };
            return { ...prev, steps: newSteps };
          });

          // Execute engine
          const results = await executeEngine(engine, context, abortControllerRef.current.signal);

          // Update step status to success
          setCurrentChain((prev) => {
            if (!prev) return prev;
            const newSteps = [...prev.steps];
            newSteps[i] = {
              ...newSteps[i],
              status: 'success',
              results,
              completed_at: new Date().toISOString(),
            };
            return { ...prev, steps: newSteps };
          });

          // Pass results to next engine as context
          context = {
            ...context,
            [`${engine}_results`]: results,
          };
        }

        // Chain completed successfully
        const endTime = Date.now();
        const completedChain: OrchestrationChain = {
          ...newChain,
          status: 'completed',
          completed_at: new Date().toISOString(),
          total_duration_ms: endTime - startTime,
        };

        setCurrentChain(completedChain);
        setHistory((prev) => [...prev, completedChain]);
        setIsRunning(false);

        return completedChain;
      } catch (error) {
        // Chain failed
        const endTime = Date.now();
        const failedChain: OrchestrationChain = {
          ...newChain,
          status: 'failed',
          completed_at: new Date().toISOString(),
          total_duration_ms: endTime - startTime,
        };

        setCurrentChain(failedChain);
        setHistory((prev) => [...prev, failedChain]);
        setIsRunning(false);

        throw error;
      }
    },
    []
  );

  /**
   * Ejecutar un motor individual
   */
  const executeEngine = useCallback(
    async (engine: InnovationEngine, context: any, signal: AbortSignal) => {
      const res = await authenticatedFetch(`/api/v1/predictions/${engine}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context,
          orchestration: true,
        }),
        signal,
      });

      if (!res.ok) {
        throw new Error(`Engine ${engine} failed: HTTP ${res.status}`);
      }

      return await res.json();
    },
    []
  );

  /**
   * Cancelar la cadena actual
   */
  const cancelChain = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsRunning(false);
      setCurrentChain((prev) => (prev ? { ...prev, status: 'failed' } : null));
    }
  }, []);

  /**
   * Limpiar historial
   */
  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  /**
   * Obtener cadena por tipo
   */
  const getChainByType = useCallback((type: OrchestrationChainType) => {
    return ORCHESTRATION_CHAINS[type];
  }, []);

  return {
    currentChain,
    isRunning,
    history,
    runChain,
    cancelChain,
    clearHistory,
    getChainByType,
    ORCHESTRATION_CHAINS,
  };
}

/**
 * Hook auxiliar para auto-trigger de cadenas basado en eventos
 */
export function useAutoOrchestration() {
  const { runChain } = useOrchestrationChain();

  /**
   * Auto-trigger en detección de debt técnico
   */
  const triggerOnDebtDetected = useCallback(
    async (context: any) => {
      await runChain('debt_to_routing', context);
    },
    [runChain]
  );

  /**
   * Auto-trigger en degradación de performance
   */
  const triggerOnPerformanceDrop = useCallback(
    async (context: any) => {
      await runChain('performance_to_security', context);
    },
    [runChain]
  );

  /**
   * Auto-trigger en falla de tests
   */
  const triggerOnTestFailure = useCallback(
    async (context: any) => {
      await runChain('test_to_security', context);
    },
    [runChain]
  );

  /**
   * Auto-trigger en conflictos de routing
   */
  const triggerOnRoutingConflict = useCallback(
    async (context: any) => {
      await runChain('routing_to_security', context);
    },
    [runChain]
  );

  return {
    triggerOnDebtDetected,
    triggerOnPerformanceDrop,
    triggerOnTestFailure,
    triggerOnRoutingConflict,
  };
}
