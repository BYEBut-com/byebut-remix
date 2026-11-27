'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useAuthStore } from '@/contexts/auth-store';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/use-toast';
import { resolveRustWsEndpoint } from '@/lib/wsUrl';

/**
 * Device Detail Page with WebSocket Integration and REST Polling Fallback
 *
 * **Task 11: Integrate WebSocket in Device Detail Page**
 * **Task 13: WebSocket Error Handling and Fallback**
 *
 * Features:
 * - Establishes WebSocket connection on mount
 * - Receives `metrics_update` events and updates chart without page refresh
 * - Filters events to only show data for current device
 * - Shows toast notification for `burnout_alert` events
 * - Toast color matches severity (yellow=warning, red=critical)
 * - Connection closes on page navigation
 *
 * Fallback Features (Task 13):
 * - Falls back to REST API polling when WebSocket disconnected after max retries
 * - Polling interval: 30 seconds (backend-friendly)
 * - Warning banner shown during polling mode
 * - Attempts WebSocket reconnection every 60 seconds in background
 * - Automatically stops polling when WebSocket reconnects
 * - Banner disappears on successful reconnection
 *
 * WebSocket message format (backend contract):
 * - metrics_update: { type, data: { device_id, screen_time, app_usage, last_updated } }
 * - burnout_alert: { type, data: { device_id, severity, message, recommendation } }
 */

interface DeviceMetrics {
  device_id: string;
  screen_time: number;
  app_usage: Record<string, number>;
  last_updated: string | null;
}

interface BurnoutAlert {
  device_id: string;
  severity: 'warning' | 'critical';
  message: string;
  recommendation: string;
}

interface Device {
  id: string;
  device_id: string;
  owner_id: string;
  device_type: string;
  metadata?: {
    screen_time?: number;
    app_usage?: Record<string, number>;
    last_updated?: string;
    last_sentiment?: {
      sentiment: 'positive' | 'neutral' | 'negative';
      confidence: number;
      child_safe: boolean;
      timestamp: string;
      activity?: string;
      summary?: string;
    };
  };
  last_heartbeat?: string;
}

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const deviceId = params.id;
  const { session, isAuthenticated } = useAuthStore();
  const { toast } = useToast();

  const [metrics, setMetrics] = useState<DeviceMetrics | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isPollingMode, setIsPollingMode] = useState(false);
  const [lastSentiment, setLastSentiment] = useState<{
    sentiment: 'positive' | 'neutral' | 'negative';
    confidence: number;
    child_safe: boolean;
    timestamp: string;
    activity?: string;
    summary?: string;
  } | null>(null);

  // Refs for polling and reconnection timers
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // WS del rust-sidecar ws-server (:8085): directo via env en dev, o vía
  // proxy /rust-ws en el puerto de la API en prod single-port.
  const wsUrl = resolveRustWsEndpoint();
  // '' = same-origin: Next rewrites proxyan /api/* al backend (:3102 en dev).
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || '';

  // Initialize WebSocket connection with JWT token
  const { status, on, off, reconnectAttempts, connect } = useWebSocket({
    url: wsUrl,
    token: session?.access_token,
    accountId: session?.user?.id,
    autoReconnect: true,
    connectOnMount: true,
    maxReconnectAttempts: 10,
  });

  /**
   * Fetch device data from REST API
   * Used as fallback when WebSocket is unavailable
   */
  const fetchDeviceData = useCallback(async () => {
    if (!deviceId || !session?.access_token) return;

    try {
      console.log('[DeviceDetailPage] Polling device data from REST API');
      const response = await fetch(`${backendUrl}/api/v1/devices/${deviceId}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!response.ok) {
        console.error('[DeviceDetailPage] Failed to fetch device data:', response.status);
        return;
      }

      const data = await response.json();
      const device: Device = data.device;

      // Extract metrics from device metadata
      if (device.metadata) {
        const polledMetrics: DeviceMetrics = {
          device_id: device.device_id,
          screen_time: device.metadata.screen_time || 0,
          app_usage: device.metadata.app_usage || {},
          last_updated: device.metadata.last_updated || null,
        };

        console.log('[DeviceDetailPage] Updating metrics from REST API:', polledMetrics);
        setMetrics(polledMetrics);

        // Also extract last_sentiment if available
        if (device.metadata.last_sentiment) {
          console.log(
            '[DeviceDetailPage] Updating sentiment from REST API:',
            device.metadata.last_sentiment
          );
          setLastSentiment(device.metadata.last_sentiment);
        }
      }
    } catch (error) {
      console.error('[DeviceDetailPage] Error fetching device data:', error);
    }
  }, [deviceId, session?.access_token, backendUrl]);

  /**
   * Start REST API polling
   * Called when WebSocket reaches max retries
   */
  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return; // Already polling

    console.log('[DeviceDetailPage] Starting REST API polling (30s interval)');
    setIsPollingMode(true);

    // Initial fetch
    fetchDeviceData();

    // Poll every 30 seconds
    pollingIntervalRef.current = setInterval(() => {
      fetchDeviceData();
    }, 30000); // 30 seconds
  }, [fetchDeviceData]);

  /**
   * Stop REST API polling
   * Called when WebSocket reconnects successfully
   */
  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      console.log('[DeviceDetailPage] Stopping REST API polling');
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    setIsPollingMode(false);
  }, []);

  /**
   * Start background WebSocket reconnection attempts
   * Tries to reconnect every 60 seconds while in polling mode
   */
  const startBackgroundReconnection = useCallback(() => {
    if (reconnectIntervalRef.current) return; // Already attempting

    console.log('[DeviceDetailPage] Starting background WebSocket reconnection (60s interval)');

    reconnectIntervalRef.current = setInterval(() => {
      console.log('[DeviceDetailPage] Attempting background WebSocket reconnection');
      connect();
    }, 60000); // 60 seconds
  }, [connect]);

  /**
   * Stop background WebSocket reconnection attempts
   */
  const stopBackgroundReconnection = useCallback(() => {
    if (reconnectIntervalRef.current) {
      console.log('[DeviceDetailPage] Stopping background reconnection attempts');
      clearInterval(reconnectIntervalRef.current);
      reconnectIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Register WebSocket event handlers
  useEffect(() => {
    if (!deviceId) return;

    /**
     * Handle metrics_update event
     * Filters by device_id and updates metrics state
     */
    const handleMetricsUpdate = (data: DeviceMetrics) => {
      // Only update if this is the current device
      if (data.device_id === deviceId) {
        console.log('[DeviceDetailPage] Received metrics update:', data);
        setMetrics(data);
      }
    };

    /**
     * Handle burnout_alert event
     * Shows toast notification with severity-based variant
     */
    const handleBurnoutAlert = (data: BurnoutAlert) => {
      // Only show alert if this is the current device
      if (data.device_id === deviceId) {
        console.log('[DeviceDetailPage] Received burnout alert:', data);

        // Map severity to toast variant
        const variant = data.severity === 'critical' ? 'destructive' : 'default';

        toast({
          title: data.message,
          description: data.recommendation,
          variant,
        });
      }
    };

    // Register handlers
    on('metrics_update', handleMetricsUpdate);
    on('burnout_alert', handleBurnoutAlert);

    // Cleanup handlers on unmount
    return () => {
      off('metrics_update', handleMetricsUpdate);
      off('burnout_alert', handleBurnoutAlert);
    };
  }, [deviceId, on, off, toast]);

  /**
   * Handle WebSocket connection status changes
   * Task 13: Switch to polling when WebSocket reaches max retries
   */
  useEffect(() => {
    // WebSocket connected - stop polling and background reconnection
    if (status === 'connected') {
      console.log('[DeviceDetailPage] WebSocket connected - stopping polling');
      stopPolling();
      stopBackgroundReconnection();
    }

    // WebSocket disconnected after max retries - start polling
    if (status === 'disconnected' && reconnectAttempts >= 10) {
      console.log('[DeviceDetailPage] WebSocket disconnected (max retries) - starting polling');
      startPolling();
      startBackgroundReconnection();
    }

    // WebSocket reconnecting - do nothing (automatic reconnection in progress)
    // The hook handles reconnection logic
  }, [
    status,
    reconnectAttempts,
    startPolling,
    stopPolling,
    startBackgroundReconnection,
    stopBackgroundReconnection,
  ]);

  /**
   * Cleanup: Stop all timers on unmount
   */
  useEffect(() => {
    return () => {
      stopPolling();
      stopBackgroundReconnection();
    };
  }, [stopPolling, stopBackgroundReconnection]);

  // Prevent SSR/build rendering
  if (!isMounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-slate-400 mt-4">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para ver dispositivos</p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Header with device ID and connection status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dispositivo {deviceId}</h1>
          <p className="text-slate-400 mt-2">Monitoreo en tiempo real</p>
        </div>

        {/* Connection status indicator */}
        <div className="flex items-center gap-2">
          {status === 'connected' && (
            <>
              <span className="h-3 w-3 rounded-full bg-green-500 animate-pulse"></span>
              <span className="text-sm text-green-400 font-medium">🟢 Conectado</span>
            </>
          )}
          {status === 'disconnected' && !isPollingMode && (
            <>
              <span className="h-3 w-3 rounded-full bg-red-500"></span>
              <span className="text-sm text-red-400 font-medium">🔴 Desconectado</span>
            </>
          )}
          {status === 'reconnecting' && (
            <>
              <span className="h-3 w-3 rounded-full bg-yellow-500 animate-pulse"></span>
              <span className="text-sm text-amber-400 font-medium">🟡 Reconectando...</span>
            </>
          )}
          {isPollingMode && (
            <>
              <span className="h-3 w-3 rounded-full bg-orange-500 animate-pulse"></span>
              <span className="text-sm text-orange-400 font-medium">🟠 Modo sin conexión</span>
            </>
          )}
        </div>
      </div>

      {/* Polling mode warning banner - Task 13 */}
      {isPollingMode && (
        <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <div className="text-orange-400 mt-0.5">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-medium text-orange-300">
                Modo sin conexión — datos se actualizan cada 30s
              </h3>
              <p className="text-sm text-orange-200/80 mt-1">
                La conexión en tiempo real no está disponible. Los datos se actualizan
                automáticamente cada 30 segundos desde el servidor. Estamos intentando reconectar en
                segundo plano.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Metrics display */}
      {metrics ? (
        <div className="grid gap-6">
          {/* Sentiment widget */}
          {lastSentiment && (
            <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
              <h2 className="text-lg font-semibold mb-4">Bienestar Emocional</h2>
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  {/* Sentiment badge */}
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className={`
                      px-4 py-2 rounded-full font-semibold text-white
                      ${lastSentiment.sentiment === 'positive' ? 'bg-green-500' : ''}
                      ${lastSentiment.sentiment === 'neutral' ? 'bg-blue-500' : ''}
                      ${lastSentiment.sentiment === 'negative' ? 'bg-red-500' : ''}
                    `}
                    >
                      {lastSentiment.sentiment === 'positive' && '😊 Positivo'}
                      {lastSentiment.sentiment === 'neutral' && '😐 Neutral'}
                      {lastSentiment.sentiment === 'negative' && '😞 Negativo'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-300">
                        Confianza: {(lastSentiment.confidence * 100).toFixed(0)}%
                      </p>
                      <p
                        className={`text-xs font-medium ${lastSentiment.child_safe ? 'text-green-400' : 'text-red-400'}`}
                      >
                        {lastSentiment.child_safe ? '✓ Seguro para menores' : '⚠ Revisar contenido'}
                      </p>
                    </div>
                  </div>

                  {/* Activity context */}
                  {(lastSentiment.activity || lastSentiment.summary) && (
                    <div className="bg-[#0B0F19] rounded p-3 text-sm">
                      <p className="text-slate-400">
                        <span className="font-medium">Actividad:</span>{' '}
                        {lastSentiment.activity || 'desconocida'}
                      </p>
                      {lastSentiment.summary && (
                        <p className="text-slate-400 mt-1">
                          <span className="font-medium">Contenido:</span> {lastSentiment.summary}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Timestamp */}
                  <p className="text-xs text-slate-400 mt-3">
                    Última actualización:{' '}
                    {new Date(lastSentiment.timestamp).toLocaleTimeString('es-AR')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Screen time card */}
          <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
            <h2 className="text-lg font-semibold mb-4">Tiempo de pantalla</h2>
            <div className="text-4xl font-bold text-emerald-600">
              {metrics.screen_time} <span className="text-xl text-slate-400">minutos</span>
            </div>
            <p className="text-sm text-slate-400 mt-2">
              Última actualización:{' '}
              {metrics.last_updated
                ? new Date(metrics.last_updated).toLocaleTimeString('es-AR')
                : 'sin datos'}
              {isPollingMode && <span className="ml-2 text-orange-400">(vía polling)</span>}
            </p>
          </div>

          {/* App usage card */}
          {Object.keys(metrics.app_usage).length > 0 && (
            <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
              <h2 className="text-lg font-semibold mb-4">Uso por aplicación</h2>
              <div className="space-y-3">
                {Object.entries(metrics.app_usage).map(([app, minutes]) => (
                  <div key={app} className="flex items-center justify-between">
                    <span className="text-slate-300">{app}</span>
                    <span className="font-medium text-slate-100">{minutes} min</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-12 text-center">
          <div className="text-slate-400 mb-4">
            <svg
              className="h-16 w-16 mx-auto"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-slate-100 mb-2">Esperando datos</h3>
          <p className="text-slate-400">
            {isPollingMode
              ? 'Los datos se actualizarán automáticamente cuando el dispositivo envíe telemetría (polling cada 30s)'
              : 'Los datos se actualizarán en tiempo real cuando el dispositivo envíe telemetría'}
          </p>
        </div>
      )}

      {/* WebSocket disconnected info (only when not in polling mode) */}
      {status === 'disconnected' && !isPollingMode && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <div className="text-amber-400 mt-0.5">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-medium text-amber-300">Sin conexión en tiempo real</h3>
              <p className="text-sm text-amber-200/80 mt-1">
                La conexión WebSocket está inactiva. Intentando reconectar automáticamente...
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
