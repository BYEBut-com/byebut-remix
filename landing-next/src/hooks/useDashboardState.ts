/**
 * useDashboardState - Hook para delegar estado del dashboard al predictor Rust
 *
 * Este hook permite:
 * - Persistir preferencias del usuario en el predictor
 * - Aprender patrones de uso (qué motor usa cuándo)
 * - Guardar configuración de widgets
 * - Recordar comandos frecuentes
 * - Sincronizar estado entre sesiones
 *
 * Integration with: rust-prediction-sidecar (puerto 8087)
 * Endpoints:
 * - POST /api/v1/predictions/state/save
 * - GET /api/v1/predictions/state/load
 * - POST /api/v1/predictions/state/sync
 */

'use client';

import { useState, useCallback, useEffect } from 'react';
import { authenticatedFetch } from '@/lib/api';

export interface DashboardPreferences {
  default_engine?: string;
  auto_run_chains?: boolean;
  show_recommendations?: boolean;
  compact_mode?: boolean;
  theme?: 'light' | 'dark' | 'auto';
  widget_layout?: any;
  shortcut_overrides?: Record<string, string>;
}

export interface UserPatterns {
  most_used_engine?: string;
  peak_usage_hours?: number[];
  frequent_commands?: string[];
  preferred_orchestration_chains?: string[];
  average_session_duration?: number;
}

export interface DashboardState {
  preferences: DashboardPreferences;
  patterns: UserPatterns;
  last_sync?: string;
  version: number;
}

export function useDashboardState() {
  const [state, setState] = useState<DashboardState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  /**
   * Cargar estado desde el predictor
   */
  const loadState = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await authenticatedFetch('/api/v1/predictions/state/load');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      setState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load state');
      console.error('[DashboardState] Error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Guardar estado en el predictor
   */
  const saveState = useCallback(
    async (partialState: Partial<DashboardState>) => {
      setIsSyncing(true);
      setError(null);

      try {
        const res = await authenticatedFetch('/api/v1/predictions/state/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...state,
            ...partialState,
            last_sync: new Date().toISOString(),
            version: (state?.version || 0) + 1,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        setState(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save state');
        console.error('[DashboardState] Error:', err);
      } finally {
        setIsSyncing(false);
      }
    },
    [state]
  );

  /**
   * Sincronizar estado bidireccionalmente
   */
  const syncState = useCallback(async () => {
    setIsSyncing(true);
    setError(null);

    try {
      const res = await authenticatedFetch('/api/v1/predictions/state/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      setState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync state');
      console.error('[DashboardState] Error:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [state]);

  /**
   * Actualizar preferencias
   */
  const updatePreferences = useCallback(
    async (preferences: Partial<DashboardPreferences>) => {
      await saveState({
        ...state,
        preferences: {
          ...state?.preferences,
          ...preferences,
        },
      });
    },
    [state, saveState]
  );

  /**
   * Registrar patrón de uso
   */
  const recordPattern = useCallback(
    async (pattern: Partial<UserPatterns>) => {
      await saveState({
        ...state,
        patterns: {
          ...state?.patterns,
          ...pattern,
        },
      });
    },
    [state, saveState]
  );

  /**
   * Registrar uso de motor
   */
  const recordEngineUsage = useCallback(
    async (engine: string) => {
      const currentUsage = state?.patterns?.most_used_engine;
      const newUsage = currentUsage === engine ? engine : engine;

      await recordPattern({
        most_used_engine: newUsage,
      });
    },
    [state?.patterns?.most_used_engine, recordPattern]
  );

  /**
   * Registrar comando ejecutado
   */
  const recordCommand = useCallback(
    async (commandId: string) => {
      const frequentCommands = state?.patterns?.frequent_commands || [];
      const updatedCommands = [commandId, ...frequentCommands.filter((c) => c !== commandId)].slice(
        0,
        10
      );

      await recordPattern({
        frequent_commands: updatedCommands,
      });
    },
    [state?.patterns?.frequent_commands, recordPattern]
  );

  /**
   * Registrar hora de uso (para aprender peak hours)
   */
  const recordUsageHour = useCallback(async () => {
    const currentHour = new Date().getHours();
    const peakHours = state?.patterns?.peak_usage_hours || [];

    // Increment count for this hour
    const updatedHours = [...peakHours];
    const hourIndex = updatedHours.indexOf(currentHour);
    if (hourIndex >= 0) {
      // Move this hour to front (most recent)
      updatedHours.splice(hourIndex, 1);
      updatedHours.unshift(currentHour);
    } else {
      updatedHours.unshift(currentHour);
    }

    // Keep only top 5 hours
    const topHours = updatedHours.slice(0, 5);

    await recordPattern({
      peak_usage_hours: topHours,
    });
  }, [state?.patterns?.peak_usage_hours, recordPattern]);

  /**
   * Cargar estado inicial
   */
  useEffect(() => {
    loadState();
  }, [loadState]);

  /**
   * Auto-sync cada 5 minutos
   */
  useEffect(() => {
    const interval = setInterval(
      () => {
        if (state) {
          syncState();
        }
      },
      5 * 60 * 1000
    ); // 5 minutos

    return () => clearInterval(interval);
  }, [state, syncState]);

  return {
    state,
    isLoading,
    error,
    isSyncing,
    loadState,
    saveState,
    syncState,
    updatePreferences,
    recordPattern,
    recordEngineUsage,
    recordCommand,
    recordUsageHour,
  };
}

/**
 * Hook auxiliar para persistencia de widgets
 */
export function useWidgetLayout() {
  const { state, updatePreferences } = useDashboardState();

  const saveLayout = useCallback(
    async (layout: any) => {
      await updatePreferences({
        widget_layout: layout,
      });
    },
    [updatePreferences]
  );

  const getLayout = useCallback(() => {
    return state?.preferences?.widget_layout || null;
  }, [state?.preferences?.widget_layout]);

  return {
    layout: getLayout(),
    saveLayout,
  };
}
