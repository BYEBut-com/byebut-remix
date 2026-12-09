'use client';

import React, { useState, useEffect, useCallback } from 'react';

interface AgroAlert {
  id: string;
  org_id: string;
  field_id: string | null;
  kind: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  data: Record<string, unknown>;
  status: 'open' | 'acknowledged' | 'resolved';
  created_at: string;
  agro_fields?: {
    name: string;
  } | null;
}

interface AgroAlertsPanelProps {
  orgId: string;
  token?: string;
}

export function AgroAlertsPanel({ orgId, token }: AgroAlertsPanelProps) {
  const [alerts, setAlerts] = useState<AgroAlert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('open');

  const fetchAlerts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      if (orgId) {
        headers['x-organization-id'] = orgId;
      }

      const res = await fetch(`/api/agro/alerts?status=${statusFilter}`, {
        headers,
      });

      if (!res.ok) {
        throw new Error('Error al cargar las alertas agro');
      }

      const json = await res.json();
      setAlerts(json.alerts || []);
    } catch (err: any) {
      setError(err.message || 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, [orgId, token, statusFilter]);

  const evaluateAlerts = useCallback(async () => {
    try {
      setEvaluating(true);
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      if (orgId) {
        headers['x-organization-id'] = orgId;
      }

      const res = await fetch('/api/agro/alerts/evaluate', {
        method: 'POST',
        headers,
      });

      if (!res.ok) {
        throw new Error('Error al evaluar las alertas');
      }

      await fetchAlerts();
    } catch (err: any) {
      setError(err.message || 'Error al evaluar');
    } finally {
      setEvaluating(false);
    }
  }, [orgId, token, fetchAlerts]);

  const handleAck = async (alertId: string) => {
    try {
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      if (orgId) {
        headers['x-organization-id'] = orgId;
      }

      const res = await fetch(`/api/agro/alerts/${alertId}/ack`, {
        method: 'POST',
        headers,
      });

      if (!res.ok) {
        throw new Error('Error al reconocer la alerta');
      }

      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch (err: any) {
      setError(err.message || 'Error al procesar acción');
    }
  };

  useEffect(() => {
    if (orgId) {
      fetchAlerts();
      evaluateAlerts();
    }
  }, [orgId, fetchAlerts, evaluateAlerts]);

  const getSeverityBadgeClass = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'warning':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'info':
      default:
        return 'bg-blue-100 text-blue-800 border-blue-300';
    }
  };

  const getKindLabel = (kind: string) => {
    switch (kind) {
      case 'water_stress':
        return 'Estrés Hídrico';
      case 'frost_risk':
        return 'Riesgo de Helada';
      case 'price_spike':
        return 'Pico de Precio';
      case 'sensor_anomaly':
        return 'Anomalía de Sensor';
      case 'sensor_stale':
        return 'Sensor Sin Actividad';
      case 'market_move':
        return 'Movimiento de Mercado';
      default:
        return kind;
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h3 className="text-lg font-medium text-gray-900">Panel de Alertas Agro</h3>
          <p className="text-sm text-gray-500">
            Monitoreo inteligente de cultivos, clima y sensores en tiempo real
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="open">Abiertas</option>
            <option value="acknowledged">Reconocidas</option>
            <option value="resolved">Resueltas</option>
          </select>
          <button
            onClick={evaluateAlerts}
            disabled={evaluating}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 disabled:opacity-50"
          >
            {evaluating ? 'Evaluando...' : 'Evaluar ahora'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 p-4 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
        </div>
      ) : alerts.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-300">
          <p className="text-sm font-medium text-gray-600">
            Sin alertas — tu campo está monitoreado
          </p>
          <p className="text-xs text-gray-400 mt-1">
            No se detectaron incidentes en los parámetros evaluados.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg border border-gray-200 bg-white shadow-sm hover:border-gray-300 transition-colors gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getSeverityBadgeClass(alert.severity)}`}
                  >
                    {alert.severity.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200">
                    {getKindLabel(alert.kind)}
                  </span>
                  {alert.agro_fields?.name && (
                    <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Campo: {alert.agro_fields.name}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-semibold text-gray-900">{alert.title}</h4>
                <p className="text-sm text-gray-600">{alert.detail}</p>
                <div className="text-xs text-gray-400">
                  Creado: {new Date(alert.created_at).toLocaleString('es-UY')}
                </div>
              </div>

              {alert.status === 'open' && (
                <button
                  onClick={() => handleAck(alert.id)}
                  className="self-end sm:self-center px-3.5 py-1.5 border border-gray-300 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 whitespace-nowrap"
                >
                  Reconocer
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
