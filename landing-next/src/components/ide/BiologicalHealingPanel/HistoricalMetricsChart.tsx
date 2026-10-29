'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { AlertTriangle, Loader2 } from 'lucide-react';

export type MetricType =
  'atp_production' | 'membrane_integrity' | 'oxidative_stress' | 'apoptosis_risk';
type WindowDays = 7 | 30 | 90;

interface HistoricalDataPoint {
  timestamp: string;
  atp_production?: number;
  membrane_integrity?: number;
  oxidative_stress?: number;
  apoptosis_risk?: number;
}

interface HistoricalMetricsChartProps {
  deviceId: string;
  windowDays?: WindowDays;
  metrics?: MetricType[];
}

const METRIC_CONFIG: Record<MetricType, { color: string; label: string }> = {
  atp_production: { color: '#10b981', label: 'ATP Production' },
  membrane_integrity: { color: '#3b82f6', label: 'Membrane Integrity' },
  oxidative_stress: { color: '#f97316', label: 'Oxidative Stress' },
  apoptosis_risk: { color: '#ef4444', label: 'Apoptosis Risk' },
};

function ChartSkeleton() {
  return (
    <div className="w-full h-64 bg-slate-800 border border-slate-700 rounded-lg flex items-center justify-center animate-pulse">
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

function WindowSelector({
  value,
  onChange,
}: {
  value: WindowDays;
  onChange: (days: WindowDays) => void;
}) {
  const windows: WindowDays[] = [7, 30, 90];
  return (
    <div className="flex gap-2">
      {windows.map((days) => (
        <button
          key={days}
          onClick={() => onChange(days)}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
            value === days
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
          }`}
        >
          {days}d
        </button>
      ))}
    </div>
  );
}

export function HistoricalMetricsChart({
  deviceId,
  windowDays = 30,
  metrics = ['atp_production', 'membrane_integrity', 'oxidative_stress', 'apoptosis_risk'],
}: HistoricalMetricsChartProps) {
  const [data, setData] = useState<HistoricalDataPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [window, setWindow] = useState<WindowDays>(windowDays);
  const [visibleMetrics, setVisibleMetrics] = useState<Set<MetricType>>(new Set(metrics));
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const fetchHistoricalData = useCallback(async () => {
    setLoading(true);
    setError(null);

    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch('/api/v1/biological/metrics/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: deviceId,
          window_days: window,
          metrics,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        if (response.status === 501) {
          // Feature flag ENABLE_PREDICTIONS is OFF
          setError('Historial de métricas no disponible — feature no habilitada');
        } else if (response.status === 404) {
          setError('Dispositivo no encontrado');
        } else {
          setError(`Error ${response.status}: No se pudieron cargar los datos históricos`);
        }
        setData([]);
        return;
      }

      const result = await response.json();

      // Ensure data is an array
      const historicalData = Array.isArray(result) ? result : result.data || [];
      setData(historicalData);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        // Request was cancelled, don't update error state
        return;
      }
      setError('Error al cargar los datos históricos');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [deviceId, window, metrics]);

  useEffect(() => {
    fetchHistoricalData();

    // Cleanup on unmount
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchHistoricalData]);

  const handleWindowChange = (days: WindowDays) => {
    setWindow(days);
  };

  const handleLegendClick = (dataKey: string) => {
    const metric = dataKey as MetricType;
    setVisibleMetrics((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(metric)) {
        newSet.delete(metric);
      } else {
        newSet.add(metric);
      }
      return newSet;
    });
  };

  if (loading) {
    return <ChartSkeleton />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchHistoricalData} />;
  }

  if (data.length === 0) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 text-center">
        <p className="text-slate-400 text-sm">
          No hay datos históricos disponibles para este período
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <WindowSelector value={window} onChange={handleWindowChange} />

      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
        <ResponsiveContainer width="100%" height={400}>
          <LineChart
            data={data}
            margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
            aria-label="Gráfico histórico de métricas biológicas"
            role="img"
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
            <XAxis
              dataKey="timestamp"
              stroke="#94a3b8"
              tick={{ fontSize: 12 }}
              tickFormatter={(value) => {
                try {
                  const date = new Date(value);
                  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
                } catch {
                  return value;
                }
              }}
            />
            <YAxis
              stroke="#94a3b8"
              domain={[0, 100]}
              label={{ value: 'Porcentaje (%)', angle: -90, position: 'insideLeft' }}
              tick={{ fontSize: 12 }}
            />
            <Tooltip
              contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
              labelFormatter={(value: any) => {
                try {
                  const date = new Date(value);
                  return date.toLocaleString();
                } catch {
                  return value;
                }
              }}
              formatter={(value: any) => {
                if (typeof value === 'number') {
                  return `${value.toFixed(2)}%`;
                }
                return value;
              }}
            />
            <Legend
              onClick={(e: any) => {
                if (e.dataKey) {
                  handleLegendClick(e.dataKey);
                }
              }}
              wrapperStyle={{ cursor: 'pointer' }}
            />

            {visibleMetrics.has('atp_production') && (
              <Line
                type="monotone"
                dataKey="atp_production"
                stroke={METRIC_CONFIG.atp_production.color}
                dot={false}
                isAnimationActive={true}
                name={METRIC_CONFIG.atp_production.label}
                strokeWidth={2}
              />
            )}
            {visibleMetrics.has('membrane_integrity') && (
              <Line
                type="monotone"
                dataKey="membrane_integrity"
                stroke={METRIC_CONFIG.membrane_integrity.color}
                dot={false}
                isAnimationActive={true}
                name={METRIC_CONFIG.membrane_integrity.label}
                strokeWidth={2}
              />
            )}
            {visibleMetrics.has('oxidative_stress') && (
              <Line
                type="monotone"
                dataKey="oxidative_stress"
                stroke={METRIC_CONFIG.oxidative_stress.color}
                dot={false}
                isAnimationActive={true}
                name={METRIC_CONFIG.oxidative_stress.label}
                strokeWidth={2}
              />
            )}
            {visibleMetrics.has('apoptosis_risk') && (
              <Line
                type="monotone"
                dataKey="apoptosis_risk"
                stroke={METRIC_CONFIG.apoptosis_risk.color}
                dot={false}
                isAnimationActive={true}
                name={METRIC_CONFIG.apoptosis_risk.label}
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-xs text-slate-500">
        {/* TODO(i18n): externalize */ '• Haz clic en la leyenda para mostrar/ocultar líneas'}
      </p>
    </div>
  );
}
