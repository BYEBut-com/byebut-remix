/**
 * AnalyticsReports for Comprehensive Reporting
 *
 * Advanced analytics and reporting:
 * - Usage summaries
 * - Screen time analysis
 * - Compliance reports
 * - Performance reports
 * - Custom report builder
 */

import { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  FileText,
  Download,
  Calendar,
  Filter,
  Plus,
  Settings,
  Loader2,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { useConfirm } from '@/components/ui/confirm-dialog';

interface AnalyticsReport {
  id: string;
  name: string;
  description: string;
  report_type:
    | 'usage_summary'
    | 'screen_time_analysis'
    | 'compliance_report'
    | 'performance_report'
    | 'custom_report';
  last_generated_at: string;
  is_active: boolean;
  schedule_enabled: boolean;
}

export default function AnalyticsReports({ organizationId }: { organizationId?: string }) {
  const confirm = useConfirm();
  const [reports, setReports] = useState<AnalyticsReport[]>([]);
  const [selectedReport, setSelectedReport] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const REPORT_TYPES = [
    { id: 'usage_summary', label: 'Resumen de Uso', icon: BarChart3, color: 'blue' },
    {
      id: 'screen_time_analysis',
      label: 'Análisis de Tiempo de Pantalla',
      icon: TrendingUp,
      color: 'green',
    },
    { id: 'compliance_report', label: 'Reporte de Cumplimiento', icon: FileText, color: 'purple' },
    { id: 'performance_report', label: 'Reporte de Rendimiento', icon: BarChart3, color: 'orange' },
  ];

  // Tailwind no compila clases dinámicas — mapa estático de acentos.
  const REPORT_ICON_COLORS: Record<string, string> = {
    usage_summary: 'bg-blue-500/15 text-blue-300',
    screen_time_analysis: 'bg-emerald-500/15 text-emerald-300',
    compliance_report: 'bg-purple-500/15 text-purple-300',
    performance_report: 'bg-amber-500/15 text-amber-300',
    custom_report: 'bg-white/[0.08] text-slate-300',
  };

  // Load reports from backend
  useEffect(() => {
    loadReports();
  }, [organizationId]);

  const loadReports = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = organizationId
        ? `/api/v1/reports?organization_id=${organizationId}`
        : '/api/v1/reports';

      const response = await authenticatedFetch(url);
      if (!response.ok) {
        throw new Error('Failed to load reports');
      }
      const data = await response.json();
      setReports(data.reports || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
      console.error('Error loading reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReport = async (reportId: string) => {
    try {
      const response = await authenticatedFetch(`/api/v1/reports/${reportId}/generate`, {
        method: 'POST',
      });
      if (!response.ok) {
        throw new Error('Failed to generate report');
      }
      await loadReports(); // Refresh reports
    } catch (err) {
      console.error('Error generating report:', err);
      await confirm({
        title: 'Error',
        message: 'Error al generar el reporte',
        confirmLabel: 'Aceptar',
        cancelLabel: 'Cerrar',
      });
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    const ok = await confirm({
      title: 'Eliminar reporte',
      message: '¿Estás seguro de eliminar este reporte?',
      confirmLabel: 'Eliminar',
      cancelLabel: 'Cancelar',
      destructive: true,
    });
    if (!ok) return;

    try {
      const response = await authenticatedFetch(`/api/v1/reports/${reportId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete report');
      }
      await loadReports(); // Refresh reports
    } catch (err) {
      console.error('Error deleting report:', err);
      await confirm({
        title: 'Error',
        message: 'Error al eliminar el reporte',
        confirmLabel: 'Aceptar',
        cancelLabel: 'Cerrar',
      });
    }
  };

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Analytics y Reportes
          </h3>
          <div className="flex items-center gap-2">
            <button
              disabled
              title="Próximamente"
              className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Filter className="w-4 h-4" />
              Filtrar
            </button>
            <button
              disabled
              title="Próximamente"
              className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Nuevo Reporte
            </button>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-500">
            <AlertCircle className="w-12 h-12 mx-auto mb-3" />
            <p>Error: {error}</p>
            <button
              onClick={loadReports}
              className="mt-3 text-sm text-blue-400 hover:text-blue-300"
            >
              Reintentar
            </button>
          </div>
        ) : reports.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <BarChart3 className="w-12 h-12 mx-auto mb-3 text-slate-600" />
            <p>No hay reportes configurados</p>
          </div>
        ) : (
          reports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              reportType={REPORT_TYPES.find((t) => t.id === report.report_type)}
              iconClass={REPORT_ICON_COLORS[report.report_type]}
              onSelect={() => setSelectedReport(report)}
              onGenerate={() => handleGenerateReport(report.id)}
              onDelete={() => handleDeleteReport(report.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function ReportCard({ report, reportType, iconClass, onSelect, onGenerate, onDelete }: any) {
  const Icon = reportType?.icon || FileText;
  const c = iconClass ?? 'bg-white/[0.08] text-slate-300';

  return (
    <div
      className="border border-white/[0.08] rounded-xl p-4 bg-white/[0.02] hover:bg-white/[0.04] transition-colors cursor-pointer"
      onClick={onSelect}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg ${c} flex items-center justify-center`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-semibold text-white">{report.name}</h4>
            <p className="text-xs text-slate-500">{reportType?.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {report.schedule_enabled && <Calendar className="w-4 h-4 text-slate-500" />}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onGenerate();
            }}
            className="p-2 hover:bg-blue-500/15 rounded-lg"
            title="Generar reporte"
          >
            <Download className="w-4 h-4 text-slate-400" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-2 hover:bg-red-500/15 rounded-lg"
            title="Eliminar reporte"
          >
            <Trash2 className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      </div>
      <p className="text-sm text-slate-400 mb-2">{report.description}</p>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Generado:{' '}
          {report.last_generated_at
            ? new Date(report.last_generated_at).toLocaleDateString('es-ES')
            : 'Nunca'}
        </span>
        <span
          className={`px-2 py-0.5 rounded-full ${report.is_active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.08] text-slate-300'}`}
        >
          {report.is_active ? 'Activo' : 'Inactivo'}
        </span>
      </div>
    </div>
  );
}
