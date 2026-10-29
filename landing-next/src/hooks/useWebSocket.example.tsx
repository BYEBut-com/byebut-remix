/**
 * Usage example for useWebSocket hook
 *
 * This file demonstrates how to use the WebSocket hook in a React component.
 * Delete this file after reviewing - it's just documentation.
 */

'use client';

import { useEffect, useState } from 'react';
import { useWebSocket } from './useWebSocket';

/**
 * Example: Device Dashboard Component
 * Shows real-time metrics updates from WebSocket server
 */
export function DeviceDashboard({ deviceId }: { deviceId: string }) {
  const [metrics, setMetrics] = useState<any>(null);
  const [alerts, setAlerts] = useState<string[]>([]);

  // Initialize WebSocket connection
  const { status, on, off, send } = useWebSocket({
    url: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8082',
    token: 'your-jwt-token-here', // Get from Supabase session
    autoReconnect: true,
    reconnectInterval: 1000,
    maxReconnectAttempts: 10,
  });

  // Register event handlers
  useEffect(() => {
    // Handler for metrics updates
    const handleMetricsUpdate = (data: any) => {
      if (data.device_id === deviceId) {
        setMetrics({
          screen_time: data.screen_time,
          app_usage: data.app_usage,
          last_updated: data.last_updated,
        });
      }
    };

    // Handler for burnout alerts
    const handleBurnoutAlert = (data: any) => {
      if (data.device_id === deviceId) {
        setAlerts((prev) => [...prev, `${data.severity}: ${data.message}`]);
      }
    };

    // Handler for ESG updates
    const handleEsgUpdate = (data: any) => {
      // NOTE: ESG update received from server
    };

    // Register handlers
    on('metrics_update', handleMetricsUpdate);
    on('burnout_alert', handleBurnoutAlert);
    on('esg_update', handleEsgUpdate);

    // Cleanup: unregister handlers on unmount
    return () => {
      off('metrics_update', handleMetricsUpdate);
      off('burnout_alert', handleBurnoutAlert);
      off('esg_update', handleEsgUpdate);
    };
  }, [deviceId, on, off]);

  // Example: Send message to server
  const requestMetrics = () => {
    send('request_metrics', { device_id: deviceId });
  };

  return (
    <div className="p-4">
      {/* Connection Status */}
      <div className="mb-4">
        <span className={status === 'connected' ? 'text-green-500' : 'text-red-500'}>
          {status === 'connected' ? '🟢 Conectado' : '🔴 Desconectado'}
        </span>
      </div>

      {/* Metrics Display */}
      {metrics && (
        <div className="mb-4">
          <h2 className="text-lg font-bold">Métricas en tiempo real</h2>
          <p>Tiempo de pantalla: {metrics.screen_time} min</p>
          <p>Última actualización: {new Date(metrics.last_updated).toLocaleTimeString()}</p>
        </div>
      )}

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="mb-4">
          <h2 className="text-lg font-bold">Alertas</h2>
          <ul>
            {alerts.map((alert, index) => (
              <li key={index} className="text-red-500">
                {alert}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Actions */}
      <button
        onClick={requestMetrics}
        disabled={status !== 'connected'}
        className="px-4 py-2 bg-blue-500 text-white rounded disabled:bg-gray-300"
      >
        Solicitar métricas
      </button>
    </div>
  );
}

/**
 * Example: Simple Connection Indicator
 */
export function ConnectionIndicator() {
  const { status, reconnectAttempts } = useWebSocket({
    url: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8082',
  });

  const statusColor = {
    connected: 'bg-green-500',
    disconnected: 'bg-red-500',
    reconnecting: 'bg-yellow-500',
  };

  return (
    <div className="flex items-center gap-2">
      <div className={`w-2 h-2 rounded-full ${statusColor[status]}`} />
      <span className="text-sm">
        {status === 'reconnecting' && `Reconectando (intento ${reconnectAttempts})...`}
        {status === 'connected' && 'Conectado'}
        {status === 'disconnected' && 'Desconectado'}
      </span>
    </div>
  );
}
