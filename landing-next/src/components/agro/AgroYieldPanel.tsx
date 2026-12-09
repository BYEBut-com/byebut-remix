'use client';

import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

interface FieldOption {
  id: string;
  name: string;
  crop: string;
  hectares: number;
}

interface YieldEstimateResult {
  model: 'ensemble' | 'heuristic';
  yield_kg_ha: number;
  yield_tons_total: number;
  confidence: number;
  features_used: {
    pad_mean_30d: number;
    pad_min_30d: number;
    ibh_latest: number;
    anr_latest: number;
    precip_30d: number;
    precip_anomaly: number;
    wb_agro_gdp_yoy: number;
    grain_price_usd_t: number;
    temp_max_7d_mean: number;
    _missing: string[];
  };
  missing: string[];
  sidecar_status: 'ok' | 'fallback' | 'circuit_open';
  generated_at: string;
}

export function AgroYieldPanel() {
  const [fields, setFields] = useState<FieldOption[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string>('');
  const [estimate, setEstimate] = useState<YieldEstimateResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchFields() {
      try {
        const res = await fetch('/api/agro/fields');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            setFields(data);
            setSelectedFieldId(data[0].id);
          }
        }
      } catch (err) {
        // Silencioso o manejo básico
      }
    }
    fetchFields();
  }, []);

  const handleEstimate = async () => {
    if (!selectedFieldId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/agro/fields/${selectedFieldId}/yield-estimate`);
      if (!res.ok) {
        throw new Error('No se pudo obtener la estimación de rinde');
      }
      const data: YieldEstimateResult = await res.json();
      setEstimate(data);
    } catch (err: any) {
      setError(err.message || 'Error desconocido');
    } finally {
      setLoading(false);
    }
  };

  const chartData = estimate
    ? [
        { name: 'PAD 30d', valor: estimate.features_used.pad_mean_30d },
        { name: 'IBH', valor: estimate.features_used.ibh_latest * 50 },
        { name: 'Precip 30d (mm)', valor: estimate.features_used.precip_30d / 10 },
        { name: 'Temp Máx 7d', valor: estimate.features_used.temp_max_7d_mean },
      ]
    : [];

  return (
    <div className="p-6 bg-white dark:bg-zinc-900 rounded-lg shadow-md space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100">
            Estimador de Rinde por Campo
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Predicciones basadas en datos meteorológicos, índices INIA y modelos de ensamble.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <select
            className="px-3 py-2 border rounded-md dark:bg-zinc-800 dark:border-zinc-700 text-sm w-full md:w-64"
            value={selectedFieldId}
            onChange={(e) => setSelectedFieldId(e.target.value)}
          >
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.crop} - {f.hectares} ha)
              </option>
            ))}
            {fields.length === 0 && <option value="">Sin campos disponibles</option>}
          </select>

          <button
            onClick={handleEstimate}
            disabled={loading || !selectedFieldId}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-sm font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {loading ? 'Calculando...' : 'Estimar Rinde'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 rounded-md text-sm">
          {error}
        </div>
      )}

      {estimate && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">Rinde Estimado</span>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {estimate.yield_kg_ha.toLocaleString()} kg/ha
              </div>
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">
                Producción Total
              </span>
              <div className="text-2xl font-bold text-zinc-800 dark:text-zinc-100 mt-1">
                {estimate.yield_tons_total.toLocaleString()} tons
              </div>
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">Confianza</span>
              <div className="text-2xl font-bold text-zinc-800 dark:text-zinc-100 mt-1">
                {(estimate.confidence * 100).toFixed(0)}%
              </div>
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800 flex flex-col justify-between">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">Modelo / Motor</span>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`px-2 py-1 rounded text-xs font-semibold ${
                    estimate.model === 'ensemble'
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {estimate.model === 'ensemble' ? 'Ensemble ML' : 'Heurística'}
                </span>
              </div>
            </div>
          </div>

          {estimate.model === 'heuristic' && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 rounded-md text-xs">
              Aviso: estimación heurística, no modelo predictivo directo. Sidecar estado:{' '}
              {estimate.sidecar_status}.
            </div>
          )}

          {estimate.missing && estimate.missing.length > 0 && (
            <div className="p-3 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 rounded-md text-xs">
              Variables faltantes con fallback aplicado: {estimate.missing.join(', ')}
            </div>
          )}

          <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800">
            <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-4">
              Variables Clave Utilizadas
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" stroke="#888888" fontSize={12} />
                  <YAxis stroke="#888888" fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="valor" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
