import { Leaf, TrendingUp, TreePine, Zap, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { carbonApi, CarbonReport } from '../lib/api';

interface CarbonImpactTrackerProps {
  companyName?: string;
  employeeCount?: number;
}

export default function CarbonImpactTracker({
  companyName,
  employeeCount
}: CarbonImpactTrackerProps) {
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
      const res = await carbonApi.getReport('30d');
      if (res.error) throw new Error(res.error);
      setReport(res.data?.report || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load carbon data');
    } finally {
      setLoading(false);
    }
  }

  // Calculate equivalent metrics
  const treesEquivalent = report ? (report.total_stats.total_co2_avoided_kg / 21).toFixed(0) : '0';
  const energySavedKwh = report ? (report.total_stats.total_co2_avoided_kg * 0.5).toFixed(1) : '0';

  if (loading) {
    return (
      <div className="bg-slate-950 text-white p-6 sm:p-7 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-slate-950 text-white p-6 sm:p-7 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left">
        <div className="flex items-center justify-center py-16 text-center">
          <div className="text-red-400 text-sm">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-950 text-white p-6 sm:p-7 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left" id="carbon-impact-tracker">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-2xl text-emerald-400">
            <Leaf className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-white">
              Monitoreo de CO₂
            </h3>
            <p className="text-xs text-slate-400 font-sans">
              Ahorro de carbono por menor tiempo de pantalla y eficiencia energética.
            </p>
          </div>
        </div>
        {companyName && (
          <div className="text-[10px] font-mono text-slate-400 bg-slate-800 px-3 py-1.5 rounded-xl">
            {companyName}
          </div>
        )}
      </div>

      {/* Main Impact Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 p-5 rounded-2xl border border-emerald-500/30">
          <div className="flex items-center gap-2 mb-3">
            <Leaf className="w-5 h-5 text-emerald-400" />
            <span className="text-[10px] font-extrabold uppercase text-emerald-400 font-mono">
              CO₂ Total Evitado
            </span>
          </div>
          <div className="text-3xl font-black text-white font-mono mb-1">
            {report?.total_stats.total_co2_avoided_kg.toFixed(1) || '0'} kg
          </div>
          <div className="text-[10px] text-emerald-300 font-bold">
            +{report?.period_stats.co2_avoided_kg.toFixed(1) || '0'} kg este mes
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-500/20 to-green-600/10 p-5 rounded-2xl border border-green-500/30">
          <div className="flex items-center gap-2 mb-3">
            <TreePine className="w-5 h-5 text-green-400" />
            <span className="text-[10px] font-extrabold uppercase text-green-400 font-mono">
              Árboles Equivalentes
            </span>
          </div>
          <div className="text-3xl font-black text-white font-mono mb-1">
            {treesEquivalent}
          </div>
          <div className="text-[10px] text-green-300 font-bold">
            ~21 kg CO₂/árbol/año
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/20 to-amber-600/10 p-5 rounded-2xl border border-amber-500/30">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-5 h-5 text-amber-400" />
            <span className="text-[10px] font-extrabold uppercase text-amber-400 font-mono">
              Energía Ahorrada
            </span>
          </div>
          <div className="text-3xl font-black text-white font-mono mb-1">
            {energySavedKwh} kWh
          </div>
          <div className="text-[10px] text-amber-300 font-bold">
            Equivalente a {energySavedKwh} horas de uso
          </div>
        </div>
      </div>

      {/* Credits Overview */}
      {report && (
        <div className="bg-slate-800/50 p-5 rounded-2xl border border-slate-700">
          <h4 className="text-sm font-black text-white mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Créditos de Carbono
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Total Créditos</span>
              <span className="text-xl font-black text-white font-mono">{report.total_stats.total_credits.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Disponibles</span>
              <span className="text-xl font-black text-emerald-400 font-mono">{report.total_stats.available_credits.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Verificados</span>
              <span className="text-xl font-black text-amber-400 font-mono">{report.total_stats.verified_credits.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Ganados (30d)</span>
              <span className="text-xl font-black text-sky-400 font-mono">{report.period_stats.credits_earned.toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}

      {/* Per Employee Impact */}
      {employeeCount && report && (
        <div className="bg-gradient-to-r from-slate-800 to-slate-700 p-4 rounded-xl border border-slate-600">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Impacto por Colaborador</span>
              <span className="text-lg font-black text-white font-mono">
                {(report.total_stats.total_co2_avoided_kg / employeeCount).toFixed(2)} kg CO₂
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 font-mono block">Colaboradores</span>
              <span className="text-lg font-black text-white font-mono">{employeeCount.toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

