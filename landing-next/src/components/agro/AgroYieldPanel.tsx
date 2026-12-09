'use client';

import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { authenticatedFetch } from '@/lib/api';

interface FieldOption {
  id: string;
  name: string;
  crop_type: string | null;
  hectares: number | null;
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

interface AgroYieldPanelProps {
  orgId: string;
  fields: FieldOption[];
}

export function AgroYieldPanel({ orgId, fields }: AgroYieldPanelProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<string>('');
  const [estimate, setEstimate] = useState<YieldEstimateResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fields.length > 0 && !fields.some((f) => f.id === selectedFieldId)) {
      setSelectedFieldId(fields[0].id);
    }
  }, [fields, selectedFieldId]);

  const handleEstimate = async () => {
    if (!selectedFieldId || !orgId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/agro/fields/${selectedFieldId}/yield-estimate?org_id=${encodeURIComponent(orgId)}`
      );
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error || 'No se pudo obtener la estimación de rinde');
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
        { name: 'PAD 30d', valor: estimate.features_used.pad_mean_30d ?? 0 },
        { name: 'IBH', valor: (estimate.features_used.ibh_latest ?? 0) * 50 },
        { name: 'Precip 30d (mm)', valor: (estimate.features_used.precip_30d ?? 0) / 10 },
        { name: 'Temp Máx 7d', valor: estimate.features_used.temp_max_7d_mean ?? 0 },
      ]
    : [];

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Estimador de rinde</h3>
          <p className="text-xs text-slate-400">
            Datos meteorológicos, índices INIA y modelo heurístico (ensemble pendiente).
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-950 text-xs text-slate-200 w-full md:w-56"
            value={selectedFieldId}
            onChange={(e) => setSelectedFieldId(e.target.value)}
          >
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.crop_type ? ` (${f.crop_type}` : ''}
                {f.hectares !== null ? ` - ${f.hectares} ha)` : ')'}
              </option>
            ))}
            {fields.length === 0 && <option value="">Sin campos disponibles</option>}
          </select>

          <button
            onClick={handleEstimate}
            disabled={loading || !selectedFieldId}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {loading ? 'Calculando…' : 'Estimar rinde'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg text-xs">
          {error}
        </div>
      )}

      {estimate && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Rinde estimado
              </span>
              <div className="text-xl font-bold text-emerald-400 mt-1">
                {estimate.yield_kg_ha.toLocaleString('es-UY')} kg/ha
              </div>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Producción total
              </span>
              <div className="text-xl font-bold text-slate-100 mt-1">
                {estimate.yield_tons_total.toLocaleString('es-UY')} t
              </div>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Confianza</span>
              <div className="text-xl font-bold text-slate-100 mt-1">
                {(estimate.confidence * 100).toFixed(0)}%
              </div>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Modelo</span>
              <div className="mt-1">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                    estimate.model === 'ensemble'
                      ? 'bg-sky-500/15 text-sky-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {estimate.model === 'ensemble' ? 'Ensemble ML' : 'Heurística'}
                </span>
              </div>
            </div>
          </div>

          {estimate.model === 'heuristic' && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-lg text-xs">
              Estimación heurística — el modelo ensemble aún no está expuesto por el prediction
              sidecar. Estado del motor: {estimate.sidecar_status}.
            </div>
          )}

          {estimate.missing && estimate.missing.length > 0 && (
            <div className="p-3 bg-slate-800/60 text-slate-400 rounded-lg text-xs">
              Variables con fallback aplicado: {estimate.missing.join(', ')}
            </div>
          )}

          <div className="p-4 bg-slate-950/60 rounded-lg border border-slate-800">
            <h4 className="text-xs font-semibold text-slate-300 mb-3">
              Variables clave utilizadas
            </h4>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="valor" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
