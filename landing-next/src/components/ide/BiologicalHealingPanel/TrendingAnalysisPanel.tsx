'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { AlertTriangle, TrendingDown, TrendingUp, CheckCircle, Loader2 } from 'lucide-react';

interface TrendingData {
  timestamp: string;
  velocity: number;
}

interface Anomaly {
  timestamp: string;
  metric: string;
  severity: 'low' | 'medium' | 'critical';
  description: string;
}

interface TrendingAnalysisResponse {
  trend: 'improving' | 'stable' | 'degrading';
  velocity_percent_per_day: number;
  anomalies: Anomaly[];
  velocity_history?: TrendingData[];
}

interface TrendingAnalysisPanelProps {
  deviceId: string;
  windowDays?: number;
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center p-8">
      <Loader2 className="text-emerald-500 animate-spin" size={32} />
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="text-red-400 shrink-0 mt-0.5" size={20} />
      <div className="flex-1">
        <p className="text-red-200 text-sm font-medium">{message}</p>
        <button
          onClick={onRetry}
          className="mt-2 px-3 py-1.5 bg-red-700/80 hover:bg-red-600 text-white rounded text-xs font-medium transition"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}

function TrendBadge({ trend }: { trend: 'improving' | 'stable' | 'degrading' }) {
  const config = {
    improving: {
      icon: TrendingUp,
      bg: 'bg-emerald-900/20',
      border: 'border-emerald-700',
      text: 'text-emerald-300',
      label: 'Mejorando',
    },
    stable: {
      icon: CheckCircle,
      bg: 'bg-slate-900/20',
      border: 'border-slate-700',
      text: 'text-slate-300',
      label: 'Estable',
    },
    degrading: {
      icon: TrendingDown,
      bg: 'bg-red-900/20',
      border: 'border-red-700',
      text: 'text-red-300',
      label: 'Degradando',
    },
  };

  const cfg = config[trend];
  const Icon = cfg.icon;

  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${cfg.bg} ${cfg.border}`}>
      <Icon className={cfg.text} size={18} />
      <span className={`text-sm font-medium ${cfg.text}`}>{cfg.label}</span>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: 'low' | 'medium' | 'critical' }) {
  const config = {
    low: 'bg-yellow-900/20 text-yellow-200 border-yellow-700',
    medium: 'bg-orange-900/20 text-orange-200 border-orange-700',
    critical: 'bg-red-900/20 text-red-200 border-red-700',
  };

  return (
    <span
      className={`inline-block px-2 py-1 rounded text-xs font-medium border ${config[severity]}`}
    >
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </span>
  );
}

export function TrendingAnalysisPanel({ deviceId, windowDays = 30 }: TrendingAnalysisPanelProps) {
  const [data, setData] = useState<TrendingAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const fetchTrendingAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    try {
      const params = new URLSearchParams({
        device_id: deviceId,
        window_days: windowDays.toString(),
      });

      const response = await fetch(`/api/v1/biological/metrics/trending?${params}`, {
        method: 'GET',
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        if (response.status === 404) {
          setError('Dispositivo no encontrado');
        } else {
          setError(`Error ${response.status}: No se pudo cargar el análisis de tendencias`);
        }
        setData(null);
        return;
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return;
      }
      setError('Error al cargar el análisis de tendencias');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [deviceId, windowDays]);

  useEffect(() => {
    fetchTrendingAnalysis();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchTrendingAnalysis]);

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchTrendingAnalysis} />;
  }

  if (!data) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 text-center">
        <p className="text-slate-400 text-sm">No hay datos de tendencias disponibles</p>
      </div>
    );
  }

  const hasAnomalies = data.anomalies && data.anomalies.length > 0;

  return (
    <div className="space-y-6">
      {/* Trend Badge & Velocity */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <TrendBadge trend={data.trend} />
          <div className="text-sm font-medium text-slate-300">
            Velocidad:{' '}
            <span className="font-mono text-emerald-400">
              {data.velocity_percent_per_day > 0 ? '+' : ''}
              {data.velocity_percent_per_day.toFixed(2)}%
            </span>
            /día
          </div>
        </div>
      </div>

      {/* Velocity History Chart */}
      {data.velocity_history && data.velocity_history.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <h4 className="font-medium text-white mb-3 text-sm">Velocidad en el Tiempo</h4>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart
              data={data.velocity_history}
              margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
            >
              <defs>
                <linearGradient id="colorVelocity" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
              <XAxis
                dataKey="timestamp"
                stroke="#94a3b8"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => {
                  try {
                    const date = new Date(value);
                    return `${date.getDate()}/${date.getMonth() + 1}`;
                  } catch {
                    return value;
                  }
                }}
              />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
                formatter={(value: any) => {
                  if (typeof value === 'number') {
                    return `${value.toFixed(2)}%/día`;
                  }
                  return value;
                }}
              />
              <Area
                type="monotone"
                dataKey="velocity"
                stroke="#10b981"
                fillOpacity={1}
                fill="url(#colorVelocity)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Anomalies Section */}
      <div>
        <h4 className="font-medium text-white mb-3 text-sm">
          {hasAnomalies ? `Anomalías Detectadas (${data.anomalies.length})` : 'Estado del Sistema'}
        </h4>

        {!hasAnomalies ? (
          <div className="bg-emerald-900/20 border border-emerald-700 rounded-lg p-4 flex items-center gap-3">
            <CheckCircle className="text-emerald-400" size={20} />
            <p className="text-emerald-200 text-sm">No hay anomalías — sistema saludable</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th scope="col" className="text-left px-4 py-2 text-slate-400 font-medium">
                    Timestamp
                  </th>
                  <th scope="col" className="text-left px-4 py-2 text-slate-400 font-medium">
                    Métrica
                  </th>
                  <th scope="col" className="text-left px-4 py-2 text-slate-400 font-medium">
                    Severidad
                  </th>
                  <th scope="col" className="text-left px-4 py-2 text-slate-400 font-medium">
                    Descripción
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.anomalies.map((anomaly, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-slate-700/50 hover:bg-slate-700/30 transition"
                  >
                    <td className="px-4 py-2 text-slate-300">
                      <time dateTime={anomaly.timestamp}>
                        {new Date(anomaly.timestamp).toLocaleString()}
                      </time>
                    </td>
                    <td className="px-4 py-2 text-slate-300 font-mono">{anomaly.metric}</td>
                    <td className="px-4 py-2">
                      <SeverityBadge severity={anomaly.severity} />
                    </td>
                    <td className="px-4 py-2 text-slate-300">{anomaly.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
