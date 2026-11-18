'use client';

/**
 * usePredictorStatus — Hook de estado del Agente Predictor
 *
 * Hace polling cada 30s al Rust Sidecar para:
 * - Estado del agente (online/offline/degraded)
 * - Health score global (0-100)
 * - Alertas proactivas del predictor
 * - Estado de los 5 loops de aprendizaje continuo
 * - Metricas biologicas (mitocondrial ATP, IgNAR, Pulpo)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

const POLL_INTERVAL_MS = 30_000;
const TIMEOUT_MS = 8_000;
const RETRY_DELAY_MS = 5_000;

export type PredictorConnectionState = 'connecting' | 'online' | 'degraded' | 'offline';

export interface PredictorAlert {
  id: string;
  level: 'info' | 'warning' | 'critical';
  message: string;
  source: 'predictor' | 'biological' | 'learning' | 'security';
  timestamp: string;
  dismissed?: boolean;
}

export interface LearningLoopStatus {
  name: string;
  emoji: string;
  active: boolean;
  lastCycle?: string;
}

export interface BiologicalMetrics {
  mitochondrialAtp: number;
  sharkIgNarScore: number;
  octopusParallelism: number;
  bacterialAdaptation: boolean;
  swarmConsensus: number;
}

export interface PredictorStatus {
  connectionState: PredictorConnectionState;
  healthScore: number;
  version: string;
  uptimeSeconds: number;
  activeModules: string[];
  alerts: PredictorAlert[];
  learningLoops: LearningLoopStatus[];
  biologicalMetrics: BiologicalMetrics;
  lastPollAt: string | null;
  predictionsGenerated: number;
  debtItemsDetected: number;
  openAiConfigured: boolean;
}

const DEFAULT_LEARNING_LOOPS: LearningLoopStatus[] = [
  { name: 'PredictionFeedback', emoji: 'loop1', active: false },
  { name: 'DebtAwareGen', emoji: 'loop2', active: false },
  { name: 'SwarmCO2', emoji: 'loop3', active: false },
  { name: 'PredictionCtx', emoji: 'loop4', active: false },
  { name: 'SuccessPattern', emoji: 'loop5', active: false },
];

const DEFAULT_BIO_METRICS: BiologicalMetrics = {
  mitochondrialAtp: 0,
  sharkIgNarScore: 0,
  octopusParallelism: 0,
  bacterialAdaptation: false,
  swarmConsensus: 0,
};

const DEFAULT_STATUS: PredictorStatus = {
  connectionState: 'connecting',
  healthScore: 0,
  version: '',
  uptimeSeconds: 0,
  activeModules: [],
  alerts: [],
  learningLoops: DEFAULT_LEARNING_LOOPS,
  biologicalMetrics: DEFAULT_BIO_METRICS,
  lastPollAt: null,
  predictionsGenerated: 0,
  debtItemsDetected: 0,
  openAiConfigured: false,
};

function calculateHealthScore(agentData: Record<string, unknown>): number {
  let score = 100;
  const activeModules = (agentData.active_modules as string[]) || [];
  const criticalModules = [
    'prediction_engine',
    'intelligence_engine',
    'rule_engine',
    'security_sentry',
  ];
  const missingCritical = criticalModules.filter(
    (m) => !activeModules.some((a: string) => a.toLowerCase().includes(m.toLowerCase()))
  );
  score -= missingCritical.length * 8;
  if (!agentData.openai_configured) score -= 5;
  if (activeModules.length >= 10) score = Math.min(score + 5, 100);
  return Math.max(0, Math.min(100, score));
}

/**
 * Métricas biológicas REALES desde /api/v1/biological/health (proxy al
 * rust-sidecar :8080 — MitochondrialSystem/SharkImmune/OctopusBrain vivos).
 * Devuelve null si el sidecar no responde — el caller conserva el último
 * valor conocido en vez de fabricar estimaciones.
 */
async function fetchRealBioMetrics(): Promise<BiologicalMetrics | null> {
  try {
    const res = await fetch('/api/v1/biological/health', {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      live?: boolean;
      mitochondrial?: {
        health_metrics?: { energy_efficiency?: number };
      } | null;
      shark?: {
        last_scan_results?: {
          by_severity?: { info?: number; warning?: number; error?: number; critical?: number };
        } | null;
      } | null;
      octopus?: {
        stats?: { active_tentacles?: number; total_tentacles?: number };
      } | null;
    };
    if (!data.live) return null;

    const efficiency = data.mitochondrial?.health_metrics?.energy_efficiency;
    const sev = data.shark?.last_scan_results?.by_severity;
    const sharkScore = sev
      ? Math.max(
          0,
          Math.min(
            100,
            100 -
              (sev.critical ?? 0) * 15 -
              (sev.error ?? 0) * 8 -
              (sev.warning ?? 0) * 3 -
              (sev.info ?? 0)
          )
        )
      : 0;

    return {
      mitochondrialAtp: typeof efficiency === 'number' ? Math.round(efficiency * 100) : 0,
      sharkIgNarScore: sharkScore,
      octopusParallelism: data.octopus?.stats?.active_tentacles ?? 0,
      bacterialAdaptation: false, // sin endpoint biológico real — se reporta false honesto
      swarmConsensus: 0, // sin fuente real — 0 honesto hasta que exista métrica
    };
  } catch {
    return null;
  }
}

function estimateLearningLoops(modules: string[], capabilities: string[]): LearningLoopStatus[] {
  const all = [...modules, ...capabilities].map((s) => s.toLowerCase());
  return [
    {
      name: 'PredictionFeedback',
      emoji: 'loop1',
      active: all.some((s) => s.includes('prediction') || s.includes('feedback')),
    },
    {
      name: 'DebtAwareGen',
      emoji: 'loop2',
      active: all.some((s) => s.includes('debt') || s.includes('generator')),
    },
    {
      name: 'SwarmCO2',
      emoji: 'loop3',
      active: all.some((s) => s.includes('swarm') || s.includes('co2')),
    },
    {
      name: 'PredictionCtx',
      emoji: 'loop4',
      active: all.some((s) => s.includes('context') || s.includes('intelligence')),
    },
    {
      name: 'SuccessPattern',
      emoji: 'loop5',
      active: all.some((s) => s.includes('pattern') || s.includes('learning')),
    },
  ];
}

function generateAlerts(
  agentData: Record<string, unknown>,
  healthScore: number,
  previousAlerts: PredictorAlert[]
): PredictorAlert[] {
  const alerts: PredictorAlert[] = [];
  const now = new Date().toISOString();
  if (healthScore < 60) {
    alerts.push({
      id: 'health-low',
      level: 'critical',
      message: `Health score bajo (${healthScore}%). Revisar modulos criticos.`,
      source: 'predictor',
      timestamp: now,
    });
  } else if (healthScore < 80) {
    alerts.push({
      id: 'health-medium',
      level: 'warning',
      message: `Health score moderado (${healthScore}%). Algunos modulos no responden.`,
      source: 'predictor',
      timestamp: now,
    });
  }
  if (!agentData.openai_configured) {
    alerts.push({
      id: 'no-openai',
      level: 'info',
      message: 'OpenAI no configurado. Los insights avanzados estan desactivados.',
      source: 'predictor',
      timestamp: now,
    });
  }
  const modules = (agentData.active_modules as string[]) || [];
  if (modules.length === 0) {
    alerts.push({
      id: 'no-modules',
      level: 'critical',
      message: 'Ningun modulo activo detectado en el Rust Sidecar.',
      source: 'predictor',
      timestamp: now,
    });
  }
  const dismissedIds = previousAlerts.filter((a) => a.dismissed).map((a) => a.id);
  return alerts.map((a) => ({ ...a, dismissed: dismissedIds.includes(a.id) }));
}

export function usePredictorStatus(): {
  status: PredictorStatus;
  refresh: () => void;
  dismissAlert: (id: string) => void;
} {
  const [status, setStatus] = useState<PredictorStatus>(DEFAULT_STATUS);
  const alertsRef = useRef<PredictorAlert[]>([]);
  const isMounted = useRef(true);
  const retryCountRef = useRef(0);

  const poll = useCallback(async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await authenticatedFetch('/api/agent/status', {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeoutId);

      // Manejo específico de HTTP 429 (Rate Limiting)
      if (res.status === 429) {
        if (!isMounted.current) return;
        const delay = RETRY_DELAY_MS * Math.pow(2, Math.min(retryCountRef.current, 3));
        retryCountRef.current++;
        setStatus((prev) => ({
          ...prev,
          connectionState: 'degraded',
          healthScore: Math.max(0, prev.healthScore - 5),
          alerts: [
            {
              id: 'rate-limit',
              level: 'warning',
              message: `Rate limit del LLM. Reintentando en ${Math.round(delay / 1000)}s...`,
              source: 'predictor',
              timestamp: new Date().toISOString(),
            },
            ...prev.alerts.filter((a) => a.id !== 'rate-limit'),
          ],
          lastPollAt: new Date().toISOString(),
        }));
        setTimeout(() => {
          if (isMounted.current) void poll();
        }, delay);
        return;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Record<string, unknown>;
      if (data.health_only === true) {
        retryCountRef.current = 0;
        if (isMounted.current) {
          setStatus((prev) => ({
            ...prev,
            connectionState:
              data.status === 'connected'
                ? 'online'
                : data.status === 'degraded'
                  ? 'degraded'
                  : 'offline',
            version: typeof data.version === 'string' ? data.version : prev.version,
            alerts: prev.alerts.filter((alert) => alert.id !== 'connection-lost'),
            lastPollAt: new Date().toISOString(),
          }));
        }
        return;
      }

      const healthScore = calculateHealthScore(data);
      // Métricas biológicas reales — si el sidecar está caído se conserva el
      // último valor conocido (nunca se fabrican estimaciones).
      const bioMetrics = (await fetchRealBioMetrics()) ?? undefined;
      const loops = estimateLearningLoops(
        (data.active_modules as string[]) || [],
        (data.capabilities as string[]) || []
      );
      const alerts = generateAlerts(data, healthScore, alertsRef.current);
      alertsRef.current = alerts;
      retryCountRef.current = 0; // Reset retry count on success
      if (isMounted.current) {
        setStatus((prev) => ({
          ...prev,
          connectionState: 'online',
          healthScore,
          version: (data.version as string) || '',
          uptimeSeconds: (data.uptime_seconds as number) || 0,
          activeModules: (data.active_modules as string[]) || [],
          alerts,
          learningLoops: loops,
          biologicalMetrics: bioMetrics ?? prev.biologicalMetrics,
          lastPollAt: new Date().toISOString(),
          openAiConfigured: (data.openai_configured as boolean) || false,
        }));
      }
    } catch (err) {
      clearTimeout(timeoutId);
      if (!isMounted.current) return;
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const newState: PredictorConnectionState = isTimeout ? 'degraded' : 'offline';
      setStatus((prev) => ({
        ...prev,
        connectionState: newState,
        healthScore: newState === 'offline' ? 0 : Math.max(0, prev.healthScore - 10),
        alerts: [
          {
            id: 'connection-lost',
            level: 'critical',
            message:
              newState === 'offline'
                ? 'Rust Sidecar offline. El predictor no esta disponible.'
                : 'Rust Sidecar tardando en responder (timeout).',
            source: 'predictor',
            timestamp: new Date().toISOString(),
          },
          ...prev.alerts.filter((a) => a.id !== 'connection-lost'),
        ],
        lastPollAt: new Date().toISOString(),
      }));
    }
  }, []);

  const dismissAlert = useCallback((id: string) => {
    setStatus((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === id ? { ...a, dismissed: true } : a)),
    }));
    alertsRef.current = alertsRef.current.map((a) => (a.id === id ? { ...a, dismissed: true } : a));
  }, []);

  useEffect(() => {
    isMounted.current = true;
    void poll();
    const interval = setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);
    return () => {
      isMounted.current = false;
      clearInterval(interval);
    };
  }, [poll]);

  return { status, refresh: poll, dismissAlert };
}
