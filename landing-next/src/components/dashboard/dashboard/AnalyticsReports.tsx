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

import { useState } from 'react';
import { BarChart3, TrendingUp, FileText, Download, Calendar, Filter, Plus, Settings } from 'lucide-react';

interface AnalyticsReport {
  id: string;
  name: string;
  description: string;
  report_type: 'usage_summary' | 'screen_time_analysis' | 'compliance_report' | 'performance_report' | 'custom_report';
  last_generated_at: string;
  is_active: boolean;
  schedule_enabled: boolean;
}

export default function AnalyticsReports({ organizationId }: { organizationId?: string }) {
  const [reports, setReports] = useState<AnalyticsReport[]>([]);
  const [selectedReport, setSelectedReport] = useState<AnalyticsReport | null>(null);

  const REPORT_TYPES = [
    { id: 'usage_summary', label: 'Resumen de Uso', icon: BarChart3, color: 'blue' },
    { id: 'screen_time_analysis', label: 'Análisis de Tiempo de Pantalla', icon: TrendingUp, color: 'green' },
    { id: 'compliance_report', label: 'Reporte de Cumplimiento', icon: FileText, color: 'purple' },
    { id: 'performance_report', label: 'Reporte de Rendimiento', icon: BarChart3, color: 'orange' }
  ];

  // Mock data
  useState(() => {
    setReports([
      {
        id: 'report-1',
        name: 'Resumen Mensual de Uso',
        description: 'Resumen de uso de dispositivos y aplicaciones',
        report_type: 'usage_summary',
        last_generated_at: new Date(Date.now() - 86400000).toISOString(),
        is_active: true,
        schedule_enabled: true
      },
      {
        id: 'report-2',
        name: 'Análisis de Tiempo de Pantalla - Q3',
        description: 'Análisis detallado de tiempo de pantalla por dispositivo',
        report_type: 'screen_time_analysis',
        last_generated_at: new Date(Date.now() - 604800000).toISOString(),
        is_active: true,
        schedule_enabled: false
      }
    ]);
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5" />
            Analytics y Reportes
          </h3>
          <div className="flex items-center gap-2">
            <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Filtrar
            </button>
            <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Nuevo Reporte
            </button>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {reports.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <BarChart3 className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No hay reportes configurados</p>
          </div>
        ) : (
          reports.map(report => (
            <ReportCard
              key={report.id}
              report={report}
              reportType={REPORT_TYPES.find(t => t.id === report.report_type)}
              onSelect={() => setSelectedReport(report)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function ReportCard({ report, reportType, onSelect }: any) {
  const Icon = reportType?.icon || FileText;
  const color = reportType?.color || 'gray';

  return (
    <div className="border rounded-xl p-4 hover:shadow-md transition-shadow cursor-pointer" onClick={onSelect}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center`}>
            <Icon className={`w-5 h-5 text-${color}-600`} />
          </div>
          <div>
            <h4 className="font-semibold text-gray-900">{report.name}</h4>
            <p className="text-xs text-gray-500">{reportType?.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {report.schedule_enabled && (
            <Calendar className="w-4 h-4 text-gray-400" />
          )}
          <button className="p-2 hover:bg-gray-100 rounded-lg">
            <Download className="w-4 h-4 text-gray-600" />
          </button>
        </div>
      </div>
      <p className="text-sm text-gray-600 mb-2">{report.description}</p>
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>Generado: {new Date(report.last_generated_at).toLocaleDateString('es-ES')}</span>
        <span className={`px-2 py-0.5 rounded-full ${report.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
          {report.is_active ? 'Activo' : 'Inactivo'}
        </span>
      </div>
    </div>
  );
}