'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
} from 'recharts';
import { AlertTriangle, Loader2 } from 'lucide-react';

type Horizon = 6 | 12 | 24 | 48 | 72;
type Model = 'arima' | 'linear';

interface PredictionDataPoint {
  timestamp: string;
  actual?: number;
  predicted: number;
  confidence_lower: number;
  confidence_upper: number;
  is_forecast: boolean;
}

interface PredictionResponse {
  predictions: PredictionDataPoint[];
  confidence_score: number;
  mae: number;
  horizon_hours: number;
  model_type: Model;
}

interface PredictionPanelProps {
  deviceId: string;
  enabled: boolean;
}

function ComingSoonCard() {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h4 className="font-medium text-white">Predictive Degradation Analysis</h4>
            <span className="px-2 py-1 bg-blue-900/20 text-blue-300 rounded text-xs font-medium border border-blue-700">
              BETA
            </span>
          </div>
          <p className="text-slate-400 text-sm">
            Análisis predictivo de degradación usando modelos ARIMA y regresión lineal para
            anticipar fallos y optimizar el mantenimiento preventivo del sistema.
          </p>
        </div>
      </div>
    </div>
  );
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

function ConfidenceBadge({ score }: { score: number }) {
  let level: 'high' | 'medium' | 'low';
  let color: string;

  if (score > 0.85) {
    level = 'high';
    color = 'bg-emerald-900/20 text-emerald-300 border-emerald-700';
  } else if (score >= 0.7) {
    level = 'medium';
    color = 'bg-yellow-900/20 text-yellow-300 border-yellow-700';
  } else {
    level = 'low';
    color = 'bg-orange-900/20 text-orange-300 border-orange-700';
  }

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border ${color}`}>
      <span className="text-sm font-medium">
        {level === 'high' ? 'Alta (>85%)' : level === 'medium' ? 'Media (70-85%)' : 'Baja (<70%)'}
      </span>
    </div>
  );
}

export function PredictionPanel({ deviceId, enabled }: PredictionPanelProps) {
  const [data, setData] = useState<PredictionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [horizon, setHorizon] = useState<Horizon>(24);
  const [model, setModel] = useState<Model>('arima');
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const fetchPredictions = useCallback(async () => {
    if (!enabled) return;

    setLoading(true);
    setError(null);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch('/api/v1/biological/metrics/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: deviceId,
          horizon_hours: horizon,
          model_type: model,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        if (response.status === 404) {
          setError('Dispositivo no encontrado');
        } else if (response.status === 501) {
          setError('Predicciones no disponibles — feature no habilitada');
        } else {
          setError(`Error ${response.status}: No se pudo generar la predicción`);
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
      setError('Error al generar la predicción');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [deviceId, horizon, model, enabled]);

  useEffect(() => {
    if (enabled) {
      fetchPredictions();
    }
  }, [fetchPredictions, enabled]);

  if (!enabled) {
    return <ComingSoonCard />;
  }

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchPredictions} />;
  }

  const showLowConfidenceWarning = data && data.confidence_score < 0.7;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-slate-400 mb-2 font-medium">
            {/* TODO(i18n): externalize */ 'Horizonte (horas)'}
          </label>
          <div className="flex gap-2 flex-wrap">
            {[6, 12, 24, 48, 72].map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h as Horizon)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  horizon === h
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-2 font-medium">
            {/* TODO(i18n): externalize */ 'Modelo'}
          </label>
          <div className="flex gap-2">
            {(['arima', 'linear'] as Model[]).map((m) => (
              <button
                key={m}
                onClick={() => setModel(m)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  model === m
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      {data && data.predictions.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <ResponsiveContainer width="100%" height={350}>
            <ComposedChart
              data={data.predictions}
              margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
            >
              <defs>
                <linearGradient id="colorConfidence" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#475569" />

              {/* Reference area for critical threshold */}
              <ReferenceArea
                y1={80}
                y2={100}
                fill="#ef4444"
                fillOpacity={0.1}
                stroke="none"
                label={{
                  value: 'Zona Crítica',
                  position: 'right',
                  fill: '#ef4444',
                  fontSize: 12,
                }}
              />

              <XAxis
                dataKey="timestamp"
                stroke="#94a3b8"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => {
                  try {
                    const date = new Date(value);
                    return `${date.getDate()}/${date.getMonth() + 1} ${date.getHours()}:00`;
                  } catch {
                    return value;
                  }
                }}
              />

              <YAxis
                stroke="#94a3b8"
                domain={[0, 100]}
                label={{ value: 'Métrica (%)', angle: -90, position: 'insideLeft' }}
                tick={{ fontSize: 12 }}
              />

              <Tooltip
                contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
                formatter={(value: any) => {
                  if (typeof value === 'number') {
                    return [`${value.toFixed(2)}%`, 'Predicción'];
                  }
                  return [value, 'Predicción'];
                }}
                labelFormatter={(value: any) => {
                  try {
                    const date = new Date(value);
                    return date.toLocaleString();
                  } catch {
                    return value;
                  }
                }}
              />

              {/* Confidence interval */}
              <Area
                type="monotone"
                dataKey="confidence_upper"
                fill="url(#colorConfidence)"
                stroke="none"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="confidence_lower"
                fill="#ffffff"
                stroke="none"
                isAnimationActive={false}
              />

              {/* Historical data (solid line) */}
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#10b981"
                dot={false}
                isAnimationActive={false}
                strokeWidth={2}
                name="Datos históricos"
              />

              {/* Forecast (dotted line) */}
              <Line
                type="monotone"
                dataKey="predicted"
                stroke="#3b82f6"
                dot={false}
                isAnimationActive={false}
                strokeWidth={2}
                strokeDasharray="5 5"
                name="Predicción"
              />
            </ComposedChart>
          </ResponsiveContainer>

          <p className="text-xs text-slate-500 mt-2">
            {
              /* TODO(i18n): externalize */ '— Línea sólida: datos históricos | — — Línea punteada: predicción'
            }
          </p>
        </div>
      )}

      {/* Confidence & Accuracy Info */}
      {data && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
            <div className="text-xs text-slate-500 mb-2">Confianza del Modelo</div>
            <ConfidenceBadge score={data.confidence_score} />
            <div className="text-xs text-slate-500 mt-2">
              Score: {(data.confidence_score * 100).toFixed(1)}%
            </div>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
            <div className="text-xs text-slate-500 mb-2">Precisión del Modelo</div>
            <div className="text-lg font-mono text-emerald-400">±{data.mae.toFixed(2)}%</div>
            <div className="text-xs text-slate-500 mt-2">MAE (Error Promedio Absoluto)</div>
          </div>
        </div>
      )}

      {/* Low Confidence Warning */}
      {showLowConfidenceWarning && (
        <div className="bg-orange-900/20 border border-orange-700 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="text-orange-500 shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="font-medium text-white mb-1">Advertencia de Confianza</h4>
            <p className="text-sm text-slate-300">
              La predicción puede no ser confiable — datos insuficientes. Aumenta la ventana
              histórica para mejorar la precisión del modelo.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
