import { useState } from 'react';
import { BarChart3, TrendingUp, ShieldCheck, Building2, Users, ArrowUpRight, Sparkles, Award } from 'lucide-react';

interface IndustryBenchmark {
  id: string;
  industryName: string;
  icon: string;
  avgBurnoutRiskPct: number;
  avgErgonomicBreakAdoptionPct: number;
  avgNightCurfewCompliancePct: number;
  turnoverReductionRatePct: number;
  yourCompanyVsIndustry: 'LEADER' | 'ON_PAR' | 'NEEDS_IMPROVEMENT';
}

export default function BenchmarkingInsights() {
  const [selectedIndustry, setSelectedIndustry] = useState<string>('tech_saas');

  const benchmarks: IndustryBenchmark[] = [
    {
      id: 'tech_saas',
      industryName: 'Tecnología & Software SaaS',
      icon: '💻',
      avgBurnoutRiskPct: 38,
      avgErgonomicBreakAdoptionPct: 74,
      avgNightCurfewCompliancePct: 88,
      turnoverReductionRatePct: 22,
      yourCompanyVsIndustry: 'LEADER'
    },
    {
      id: 'healthcare_hospitals',
      industryName: 'Salud & Hospitales (Alta Exigencia)',
      icon: '🏥',
      avgBurnoutRiskPct: 52,
      avgErgonomicBreakAdoptionPct: 62,
      avgNightCurfewCompliancePct: 71,
      turnoverReductionRatePct: 18,
      yourCompanyVsIndustry: 'LEADER'
    },
    {
      id: 'finance_banking',
      industryName: 'Banca & Servicios Financieros',
      icon: '🏛️',
      avgBurnoutRiskPct: 44,
      avgErgonomicBreakAdoptionPct: 68,
      avgNightCurfewCompliancePct: 82,
      turnoverReductionRatePct: 19,
      yourCompanyVsIndustry: 'LEADER'
    },
    {
      id: 'manufacturing_retail',
      industryName: 'Manufactura & Consumo Masivo',
      icon: '🏭',
      avgBurnoutRiskPct: 35,
      avgErgonomicBreakAdoptionPct: 79,
      avgNightCurfewCompliancePct: 91,
      turnoverReductionRatePct: 24,
      yourCompanyVsIndustry: 'ON_PAR'
    }
  ];

  const activeBenchmark = benchmarks.find(b => b.id === selectedIndustry) || benchmarks[0];

  // Your Company Metrics (simulated ByeBut corporate average)
  const yourMetrics = {
    burnoutRiskPct: 18, // 18% vs 38% industry
    ergonomicBreakAdoptionPct: 92, // 92% vs 74% industry
    nightCurfewCompliancePct: 96, // 96% vs 88% industry
    retentionBoostPct: 31 // 31% vs 22%
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="benchmarking-insights">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-50 border border-violet-100 rounded-2xl text-violet-600">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Benchmarking de Bienestar Ocupacional Anonimizado (Industry Comparisons)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Compare sus indicadores de retención, tasa de burnout y desconexión digital contra los promedios globales de su sector.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-violet-100 text-violet-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-violet-700" />
          Muestras K-Anonymity (N &gt; 50k)
        </span>
      </div>

      {/* Industry Selector Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-sans">
        {benchmarks.map((b) => (
          <button
            key={b.id}
            onClick={() => setSelectedIndustry(b.id)}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
              selectedIndustry === b.id
                ? 'bg-slate-900 text-white border-slate-900 shadow-md scale-[1.02]'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <span className="text-xl">{b.icon}</span>
            <h4 className="font-bold text-xs font-display leading-tight">{b.industryName}</h4>
            <span className={`text-[10px] font-mono font-bold block ${
              selectedIndustry === b.id ? 'text-violet-300' : 'text-slate-500'
            }`}>
              Riesgo Promedio: {b.avgBurnoutRiskPct}%
            </span>
          </button>
        ))}
      </div>

      {/* Comparison Grid */}
      <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 space-y-5 text-xs font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{activeBenchmark.icon}</span>
            <div>
              <h4 className="font-black text-slate-900 text-sm font-display">
                Comparativa: Su Empresa vs. Promedio Sectorial ({activeBenchmark.industryName})
              </h4>
              <p className="text-[11px] text-slate-500">
                Basado en agregación de datos 100% anonimizados de 120,000+ profesionales.
              </p>
            </div>
          </div>

          <span className="text-[11px] font-mono font-extrabold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1 self-start sm:self-auto">
            <Award className="w-4 h-4 text-emerald-600" />
            LÍDER SECTORIAL (+42% Superior)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Burnout Risk Comparison */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-slate-700">Índice Alerta Burnout:</span>
              <span className="text-[10px] font-mono font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                -20% Menos Riesgo
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-slate-900 font-extrabold">Su Organización (ByeBut):</span>
                  <span className="text-emerald-600 font-black">{yourMetrics.burnoutRiskPct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${yourMetrics.burnoutRiskPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5 text-slate-500">
                  <span>Promedio Sector:</span>
                  <span>{activeBenchmark.avgBurnoutRiskPct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-amber-400 h-full rounded-full" style={{ width: `${activeBenchmark.avgBurnoutRiskPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Ergonomic Adoption Comparison */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-slate-700">Adopción Pausas Activas:</span>
              <span className="text-[10px] font-mono font-extrabold text-violet-600 bg-violet-50 px-2 py-0.5 rounded">
                +{yourMetrics.ergonomicBreakAdoptionPct - activeBenchmark.avgErgonomicBreakAdoptionPct}% Superior
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-slate-900 font-extrabold">Su Organización (ByeBut):</span>
                  <span className="text-violet-600 font-black">{yourMetrics.ergonomicBreakAdoptionPct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-violet-600 h-full rounded-full" style={{ width: `${yourMetrics.ergonomicBreakAdoptionPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5 text-slate-500">
                  <span>Promedio Sector:</span>
                  <span>{activeBenchmark.avgErgonomicBreakAdoptionPct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-slate-300 h-full rounded-full" style={{ width: `${activeBenchmark.avgErgonomicBreakAdoptionPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Digital Disconnect Curfew Comparison */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-slate-700">Cumplimiento Toque de Queda:</span>
              <span className="text-[10px] font-mono font-extrabold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                +{yourMetrics.nightCurfewCompliancePct - activeBenchmark.avgNightCurfewCompliancePct}% Eficiencia
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-slate-900 font-extrabold">Su Organización (ByeBut):</span>
                  <span className="text-blue-600 font-black">{yourMetrics.nightCurfewCompliancePct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-blue-600 h-full rounded-full" style={{ width: `${yourMetrics.nightCurfewCompliancePct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5 text-slate-500">
                  <span>Promedio Sector:</span>
                  <span>{activeBenchmark.avgNightCurfewCompliancePct}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-slate-300 h-full rounded-full" style={{ width: `${activeBenchmark.avgNightCurfewCompliancePct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
