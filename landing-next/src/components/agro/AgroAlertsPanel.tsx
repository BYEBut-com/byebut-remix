'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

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
}

export function AgroAlertsPanel({ orgId }: AgroAlertsPanelProps) {
  const [alerts, setAlerts] = useState<AgroAlert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('open');

  const fetchAlerts = useCallback(async () => {
    if (!orgId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await authenticatedFetch(
        `/api/v1/agro/alerts?status=${statusFilter}&org_id=${encodeURIComponent(orgId)}`
      );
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
  }, [orgId, statusFilter]);

  const evaluateAlerts = useCallback(async () => {
    if (!orgId) return;
    try {
      setEvaluating(true);
      const res = await authenticatedFetch(
        `/api/v1/agro/alerts/evaluate?org_id=${encodeURIComponent(orgId)}`,
        { method: 'POST' }
      );
      if (!res.ok) {
        throw new Error('Error al evaluar las alertas');
      }
      await fetchAlerts();
    } catch (err: any) {
      setError(err.message || 'Error al evaluar');
    } finally {
      setEvaluating(false);
    }
  }, [orgId, fetchAlerts]);

  const handleAck = async (alertId: string) => {
    if (!orgId) return;
    try {
      const res = await authenticatedFetch(
        `/api/v1/agro/alerts/${alertId}/ack?org_id=${encodeURIComponent(orgId)}`,
        { method: 'POST' }
      );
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
        return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
      case 'warning':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
      case 'info':
      default:
        return 'bg-sky-500/15 text-sky-300 border-sky-500/40';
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
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Alertas del campo</h3>
          <p className="text-xs text-slate-400">
            Monitoreo de cultivos, clima y sensores — evaluación automática al entrar.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          >
            <option value="open">Abiertas</option>
            <option value="acknowledged">Reconocidas</option>
            <option value="resolved">Resueltas</option>
          </select>
          <button
            onClick={evaluateAlerts}
            disabled={evaluating}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
          >
            {evaluating ? 'Evaluando…' : 'Evaluar ahora'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-500"></div>
        </div>
      ) : alerts.length === 0 ? (
        <div className="text-center py-8 bg-slate-950/50 rounded-lg border border-dashed border-slate-800">
          <p className="text-sm font-medium text-slate-300">
            Sin alertas — tu campo está monitoreado
          </p>
          <p className="text-xs text-slate-500 mt-1">
            No se detectaron incidentes en los parámetros evaluados.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg border border-slate-800 bg-slate-950/50 gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getSeverityBadgeClass(alert.severity)}`}
                  >
                    {alert.severity.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                    {getKindLabel(alert.kind)}
                  </span>
                  {alert.agro_fields?.name && (
                    <span className="text-[10px] font-medium text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                      Campo: {alert.agro_fields.name}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-semibold text-white">{alert.title}</h4>
                <p className="text-xs text-slate-400">{alert.detail}</p>
                <div className="text-[10px] text-slate-600">
                  Creado: {new Date(alert.created_at).toLocaleString('es-UY')}
                </div>
              </div>

              {alert.status === 'open' && (
                <button
                  onClick={() => handleAck(alert.id)}
                  className="self-end sm:self-center px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-300 bg-slate-950 hover:bg-slate-800 whitespace-nowrap"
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
