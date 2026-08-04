import { Leaf, Calculator, TrendingDown, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { carbonApi, CarbonReport } from '../lib/api';

interface CarbonMetricsProps {
  headcount?: number;
}

export default function CarbonFootprintImpactModule({ headcount }: CarbonMetricsProps) {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<CarbonReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const res = await carbonApi.getReport('90d');
      if (res.error) throw new Error(res.error);
      setReport(res.data?.report || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load carbon footprint data');
    } finally {
      setLoading(false);
    }
  }

  // Calculate impact metrics
  const co2PerEmployee = headcount && report ? (report.total_stats.total_co2_avoided_kg / headcount) : 0;
  const monthlyReduction = report ? (report.period_stats.co2_avoided_kg / 30) : 0;

  if (loading) {
    return (
      <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
        <div className="flex items-center justify-center py-16 text-center">
          <div className="text-red-600 text-sm">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="carbon-footprint-impact-module">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Leaf className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Calculadora de Impacto Ecológico
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Reducción de CO₂ por menor tiempo de pantalla y optimización energética.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="p-2 bg-emerald-100 rounded-lg text-emerald-600">
            <Calculator className="w-4 h-4" />
          </div>
          <span className="text-[10px] font-mono text-emerald-700 font-bold">ACTIVO</span>
        </div>
      </div>

      {/* Impact Calculator */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-emerald-50 to-green-50 p-5 rounded-2xl border border-emerald-200">
          <div className="flex items-center gap-2 mb-3">
            <TrendingDown className="w-5 h-5 text-emerald-600" />
            <span className="text-[10px] font-extrabold uppercase text-emerald-700 font-mono">
              Reducción Total (90d)
            </span>
          </div>
          <div className="text-3xl font-black text-emerald-700 font-mono mb-1">
            {report?.total_stats.total_co2_avoided_kg.toFixed(1) || '0'} kg
          </div>
          <div className="text-[10px] text-emerald-600 font-bold">
            {headcount ? `${co2PerEmployee.toFixed(2)} kg/colaborador` : 'Por organización'}
          </div>
        </div>

        <div className="bg-gradient-to-br from-sky-50 to-blue-50 p-5 rounded-2xl border border-sky-200">
          <div className="flex items-center gap-2 mb-3">
            <Calculator className="w-5 h-5 text-sky-600" />
            <span className="text-[10px] font-extrabold uppercase text-sky-700 font-mono">
              Promedio Diario
            </span>
          </div>
          <div className="text-3xl font-black text-sky-700 font-mono mb-1">
            {monthlyReduction.toFixed(2)} kg
          </div>
          <div className="text-[10px] text-sky-600 font-bold">
            Basado en últimos 30 días
          </div>
        </div>
      </div>

      {/* Breakdown by Source */}
      <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200">
        <h4 className="text-sm font-black text-slate-900 mb-4">Desglose por Fuente de Reducción</h4>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-emerald-500 rounded-full"></div>
              <span className="text-xs text-slate-700">Reducción Screen Time</span>
            </div>
            <span className="text-sm font-black text-slate-900 font-mono">
              {report ? (report.period_stats.co2_avoided_kg * 0.7).toFixed(1) : '0'} kg
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-sky-500 rounded-full"></div>
              <span className="text-xs text-slate-700">Eficiencia Energética</span>
            </div>
            <span className="text-sm font-black text-slate-900 font-mono">
              {report ? (report.period_stats.co2_avoided_kg * 0.2).toFixed(1) : '0'} kg
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-amber-500 rounded-full"></div>
              <span className="text-xs text-slate-700">Pausas Digitales</span>
            </div>
            <span className="text-sm font-black text-slate-900 font-mono">
              {report ? (report.period_stats.co2_avoided_kg * 0.1).toFixed(1) : '0'} kg
            </span>
          </div>
        </div>
      </div>

      {/* Certification Progress */}
      {report && (
        <div className="bg-gradient-to-r from-purple-50 to-pink-50 p-5 rounded-2xl border border-purple-200">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-black text-slate-900">Progreso de Certificación</h4>
            <span className="text-xs font-bold text-purple-700 bg-purple-100 px-2 py-1 rounded-full">
              {report.credentials?.certification_level || 'Bronze'}
            </span>
          </div>
          <div className="w-full bg-purple-200 h-3 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-purple-500 to-pink-500 h-full transition-all duration-500"
              style={{ width: `${Math.min((report.total_stats.verified_credits / 1000) * 100, 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-2 text-[10px] text-slate-600">
            <span>{report.total_stats.verified_credits} créditos verificados</span>
            <span>1000 para Silver</span>
          </div>
        </div>
      )}
    </div>
  );
}
