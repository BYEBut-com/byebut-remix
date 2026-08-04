import { Award, Download, FileText, CheckCircle2, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { carbonApi, CarbonReport, CarbonTransaction } from '../lib/api';

interface EsgReportsProps {
  companyName?: string;
  totalEmployees?: number;
}

export default function EsgSustainabilityReportsModule({ companyName, totalEmployees }: EsgReportsProps) {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<CarbonReport | null>(null);
  const [transactions, setTransactions] = useState<CarbonTransaction[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [reportRes, txRes] = await Promise.all([
        carbonApi.getReport('30d'),
        carbonApi.getTransactions({ limit: 10 })
      ]);
      
      if (reportRes.error) throw new Error(reportRes.error);
      if (txRes.error) throw new Error(txRes.error);
      
      setReport(reportRes.data?.report || null);
      setTransactions(txRes.data?.transactions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ESG data');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
        <div className="flex items-center justify-center py-16 text-center">
          <div className="text-red-600 text-sm">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="esg-sustainability-reports-module">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Reportes de Sostenibilidad ESG
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Informes combinados de salud ocupacional digital y descarbonización corporativa.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            const data = JSON.stringify({ report, transactions }, null, 2);
            const blob = new Blob([data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `esg-report-${companyName || 'organization'}-${new Date().toISOString().split('T')[0]}.json`;
            a.click();
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar Reporte
        </button>
      </div>

      {/* ESG Scores */}
      {report && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
            <span className="text-[10px] font-extrabold uppercase text-emerald-600 font-mono block mb-1">
              Ambiental (E)
            </span>
            <span className="text-2xl font-black text-emerald-700 font-mono">
              {report.total_stats.total_co2_avoided_kg.toFixed(1)} kg
            </span>
            <span className="text-[10px] text-emerald-600 font-bold block">CO₂ Evitado Total</span>
          </div>
          <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
            <span className="text-[10px] font-extrabold uppercase text-blue-600 font-mono block mb-1">
              Social (S)
            </span>
            <span className="text-2xl font-black text-blue-700 font-mono">
              {totalEmployees?.toLocaleString() || '0'}
            </span>
            <span className="text-[10px] text-blue-600 font-bold block">Colaboradores Activos</span>
          </div>
          <div className="bg-purple-50 p-4 rounded-2xl border border-purple-100">
            <span className="text-[10px] font-extrabold uppercase text-purple-600 font-mono block mb-1">
              Gobernanza (G)
            </span>
            <span className="text-2xl font-black text-purple-700 font-mono">
              {report.credentials?.certification_level || 'N/A'}
            </span>
            <span className="text-[10px] text-purple-600 font-bold block">Nivel de Certificación</span>
          </div>
        </div>
      )}

      {/* Recent Transactions */}
      <div className="space-y-3">
        <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <FileText className="w-4 h-4 text-slate-600" />
          Transacciones de Carbono Recientes
        </h4>
        {transactions.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            Sin transacciones registradas
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${tx.type === 'earned' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{tx.type === 'earned' ? 'Créditos Ganados' : 'Créditos Canjeados'}</div>
                    <div className="text-[10px] text-slate-500">{tx.source || 'Screen Time Reduction'}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-black font-mono text-slate-900">{tx.amount} créditos</div>
                  <div className="text-[10px] text-slate-500">{tx.co2_avoided_kg?.toFixed(2) || 0} kg CO₂</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Period Summary */}
      {report && (
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-5 rounded-2xl">
          <h4 className="text-sm font-black mb-3">Resumen del Periodo ({report.period})</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Créditos Ganados</span>
              <span className="text-lg font-black font-mono text-emerald-400">{report.period_stats.credits_earned}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">CO₂ Evitado</span>
              <span className="text-lg font-black font-mono text-emerald-400">{report.period_stats.co2_avoided_kg.toFixed(1)} kg</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Transacciones</span>
              <span className="text-lg font-black font-mono text-white">{report.period_stats.transaction_count}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono block">Créditos Disponibles</span>
              <span className="text-lg font-black font-mono text-amber-400">{report.total_stats.available_credits}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
