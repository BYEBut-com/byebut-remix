import { FileText, Download, ShieldCheck, CheckCircle2, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { carbonApi, CarbonReport } from '../lib/api';

interface EsgComplianceExporterProps {
  companyName?: string;
  totalEmployees?: number;
  co2SavedTn?: number;
}

export default function EsgComplianceExporter({ companyName, totalEmployees }: EsgComplianceExporterProps) {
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
      setError(err instanceof Error ? err.message : 'Failed to load ESG compliance data');
    } finally {
      setLoading(false);
    }
  }

  function exportReport(format: 'json' | 'csv') {
    if (!report) return;

    const data = {
      organization: companyName || 'Unknown',
      report_generated: new Date().toISOString(),
      period: report.period,
      total_credits: report.total_stats.total_credits,
      available_credits: report.total_stats.available_credits,
      verified_credits: report.total_stats.verified_credits,
      total_co2_avoided_kg: report.total_stats.total_co2_avoided_kg,
      certification_level: report.credentials?.certification_level,
      last_verified_at: report.credentials?.last_verified_at,
      period_credits_earned: report.period_stats.credits_earned,
      period_co2_avoided_kg: report.period_stats.co2_avoided_kg,
      period_transaction_count: report.period_stats.transaction_count,
      total_employees: totalEmployees || 0,
    };

    let content: string;
    let mimeType: string;
    let extension: string;

    if (format === 'json') {
      content = JSON.stringify(data, null, 2);
      mimeType = 'application/json';
      extension = 'json';
    } else {
      const headers = Object.keys(data);
      const values = Object.values(data).map(v => 
        typeof v === 'object' ? JSON.stringify(v) : String(v)
      );
      content = [headers.join(','), values.join(',')].join('\n');
      mimeType = 'text/csv';
      extension = 'csv';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `esg-compliance-${companyName || 'organization'}-${new Date().toISOString().split('T')[0]}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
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
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="esg-compliance-exporter">
      {/* Exporter Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Exportador de Cumplimiento ESG
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Genere informes validados para comités de sostenibilidad y auditorías gubernamentales.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {report?.credentials?.last_verified_at && (
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-[10px] font-bold font-mono">VERIFICADO</span>
            </div>
          )}
        </div>
      </div>

      {/* Compliance Status */}
      {report && (
        <div className="bg-gradient-to-r from-emerald-50 to-sky-50 p-5 rounded-2xl border border-emerald-100">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-100 rounded-xl text-emerald-600">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="flex-grow">
              <h4 className="text-sm font-black text-slate-900 mb-2">Estado de Cumplimiento ESG</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <span className="text-[10px] text-slate-500 font-mono block">Nivel Certificación</span>
                  <span className="text-sm font-black text-slate-900 uppercase">{report.credentials?.certification_level || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-mono block">Créditos Verificados</span>
                  <span className="text-sm font-black text-emerald-600">{report.total_stats.verified_credits.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-mono block">CO₂ Total Evitado</span>
                  <span className="text-sm font-black text-emerald-600">{report.total_stats.total_co2_avoided_kg.toFixed(1)} kg</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-mono block">Última Verificación</span>
                  <span className="text-sm font-black text-slate-900">
                    {report.credentials?.last_verified_at 
                      ? new Date(report.credentials.last_verified_at).toLocaleDateString() 
                      : 'Pendiente'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Export Options */}
      <div className="space-y-4">
        <h4 className="text-sm font-black text-slate-900">Opciones de Exportación</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            onClick={() => exportReport('json')}
            disabled={!report}
            className="p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Exportar JSON</div>
                <div className="text-[10px] text-slate-500">Formato estructurado para integraciones</div>
              </div>
            </div>
          </button>
          <button
            onClick={() => exportReport('csv')}
            disabled={!report}
            className="p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-100 rounded-lg text-emerald-600">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Exportar CSV</div>
                <div className="text-[10px] text-slate-500">Formato para análisis en hojas de cálculo</div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <h4 className="text-xs font-black text-slate-900 mb-2">Información de Auditoría</h4>
        <div className="grid grid-cols-2 gap-2 text-[10px]">
          <div>
            <span className="text-slate-500">Organización:</span>
            <span className="font-mono text-slate-900 ml-1">{companyName || 'N/A'}</span>
          </div>
          <div>
            <span className="text-slate-500">Periodo:</span>
            <span className="font-mono text-slate-900 ml-1">{report?.period || 'N/A'}</span>
          </div>
          <div>
            <span className="text-slate-500">Generado:</span>
            <span className="font-mono text-slate-900 ml-1">{new Date().toISOString()}</span>
          </div>
          <div>
            <span className="text-slate-500">Hash Reporte:</span>
            <span className="font-mono text-slate-900 ml-1">{report ? btoa(JSON.stringify(report)).slice(0, 16) : 'N/A'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

