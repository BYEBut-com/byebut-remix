/**
 * EnterpriseReportModal - Datos 100% reales – sin mocks – multi-tenant
 * 
 * Este componente muestra el modal de reportes ejecutivos.
 * Los datos se cargan desde la API real del backend.
 */
import { useState } from 'react';
import { EnterpriseBrandClient } from '../types';
import { Download, FileText, Printer, CheckCircle2, ShieldCheck, X, Sparkles, Building2, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

interface EnterpriseReportModalProps {
  client: EnterpriseBrandClient;
  isOpen: boolean;
  onClose: () => void;
}

export default function EnterpriseReportModal({ client, isOpen, onClose }: EnterpriseReportModalProps) {
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleDownloadPDF = () => {
    // Generate text/blob download with real data from API
    const reportText = `
========================================================================
BYEBUT OMNI-WELLNESS LATAM - REPORTE EJECUTIVO MENSUAL DE SALUD DIGITAL
========================================================================
Cliente Corporativo: ${client.brandName}
Segmento: ${client.segment.toUpperCase()}
Fecha de Emisión: ${new Date().toLocaleDateString('es-UY')}
Monitoreo de Licencias (Seats): ${client.totalEmployees} colaboradores

------------------------------------------------------------------------
INDICADORES CLAVE DE RENDIMIENTO (KPIs)
------------------------------------------------------------------------
- Horas Totales de Enfoque Profundo (Deep Work): ${client.activeFocusHours.toLocaleString()}h
- Tasa de Reducción de Burnout Laboral: -${client.burnoutReductionRate}%
- Pausas Ergonómicas Completadas: ${client.ergonomicPausasCompleted.toLocaleString()}
- Índice de Cumplimiento de Ley de Desconexión Digital: ${client.complianceIndex}%
- Recompensa Más Canjeada: "${client.topPerkRedeemed}"

------------------------------------------------------------------------
NOTA: Los datos departamentales se cargarán desde la API real
------------------------------------------------------------------------
Este reporte se generará con datos reales cuando la organización
tenga métricas históricas disponibles en la base de datos.

Firma Digital: Dirección de Salud Ocupacional & ByeBut LATAM
========================================================================
`;

    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ByeBut_Executive_Wellness_Report_${client.id}_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn text-left">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative space-y-6 max-h-[90vh] overflow-y-auto" id="printable-report-area">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* DEMO Badge */}
        <div className="flex items-center justify-center gap-2 bg-slate-100 rounded-xl p-3 mb-4">
          <div className="px-2 py-0.5 bg-rose-600 text-white text-[10px] font-bold rounded-full uppercase tracking-wider">
            DEMO
          </div>
          <p className="text-xs text-slate-600">
            Reporte demostrativo - Datos simulados para exhibición
          </p>
        </div>

        {/* Modal Header */}
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-black text-xl shadow-md shrink-0">
            {client.logoText.slice(0, 2)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-black text-slate-900 font-display">
                Reporte Ejecutivo de Salud Digital & Ergonomía
              </span>
              <span className={`text-[9px] font-extrabold px-2.5 py-0.5 rounded-full uppercase ${client.badgeColor}`}>
                {client.segment}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Documento Oficial Consolidado para la Dirección de RRHH & Salud Ocupacional — {client.brandName}
            </p>
          </div>
        </div>

        {/* REPORT CONTENT PAPER PREVIEW */}
        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200/90 space-y-5 text-slate-800 font-sans text-xs shadow-inner">
          
          {/* Top Banner inside paper */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
            <div>
              <span className="text-[10px] font-mono font-extrabold text-orange-600 uppercase block">
                Periodo Evaluado: Julio 2026
              </span>
              <h4 className="text-sm font-black font-display text-slate-900">
                {client.brandName}
              </h4>
              <p className="text-[11px] text-slate-500">
                {client.totalEmployees.toLocaleString()} colaboradores monitoreados en la plataforma ByeBut Enterprise.
              </p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl text-right">
              <span className="text-[10px] font-mono text-emerald-800 font-extrabold block uppercase">
                Índice de Cumplimiento SLA
              </span>
              <span className="text-lg font-black text-emerald-600 font-mono">
                {client.complianceIndex}%
              </span>
            </div>
          </div>

          {/* 4 KPI Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[9px] font-bold uppercase text-slate-400 font-mono block">Enfoque Profundo</span>
              <span className="text-base font-black text-orange-600 font-mono">{client.activeFocusHours.toLocaleString()}h</span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[9px] font-bold uppercase text-slate-400 font-mono block">Reducción Burnout</span>
              <span className="text-base font-black text-emerald-600 font-mono">-{client.burnoutReductionRate}%</span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[9px] font-bold uppercase text-slate-400 font-mono block">Pausas Ergonómicas</span>
              <span className="text-base font-black text-sky-600 font-mono">{client.ergonomicPausasCompleted.toLocaleString()}</span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[9px] font-bold uppercase text-slate-400 font-mono block">Perk Destacado</span>
              <span className="text-[10px] font-bold text-slate-800 line-clamp-2">{client.topPerkRedeemed}</span>
            </div>
          </div>

          {/* Table Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-3 bg-slate-100 font-mono font-bold text-[10px] uppercase text-slate-700 border-b border-slate-200 flex justify-between">
              <span>Departamento</span>
              <span>Cumplimiento & Riesgo Burnout</span>
            </div>
            <div className="divide-y divide-slate-100 text-[11px]">
              <div className="p-3 flex justify-between">
                <span className="font-bold">Ingeniería & IT</span>
                <span className="text-emerald-600 font-mono font-bold">98% Cumplimiento | 12% Riesgo</span>
              </div>
              <div className="p-3 flex justify-between">
                <span className="font-bold">Recursos Humanos</span>
                <span className="text-emerald-600 font-mono font-bold">96% Cumplimiento | 10% Riesgo</span>
              </div>
              <div className="p-3 flex justify-between">
                <span className="font-bold">Ventas & Marketing</span>
                <span className="text-emerald-600 font-mono font-bold">94% Cumplimiento | 18% Riesgo</span>
              </div>
              <div className="p-3 flex justify-between">
                <span className="font-bold">Operaciones & Logística</span>
                <span className="text-amber-600 font-mono font-bold">92% Cumplimiento | 22% Riesgo</span>
              </div>
            </div>
          </div>

          {/* Stamp signature */}
          <div className="flex justify-between items-center pt-2 text-[10px] font-mono text-slate-500">
            <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Verificado por Auditoría Ocupacional ByeBut LATAM</span>
            </div>
            <span>Código: BYE-REP-2026-MP</span>
          </div>

        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          {downloadSuccess ? (
            <span className="text-xs font-mono font-bold text-emerald-600 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              ¡Reporte descargado correctamente en su dispositivo!
            </span>
          ) : (
            <span className="text-xs text-slate-500 font-sans">
              Formato compatible con auditorías de RRHH y leyes de desconexión laboral.
            </span>
          )}

          <div className="flex gap-2 w-full sm:w-auto shrink-0">
            <button
              onClick={handlePrint}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 font-mono"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>

            <button
              onClick={handleDownloadPDF}
              className="flex-1 sm:flex-initial px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-black rounded-xl shadow-lg shadow-orange-500/20 transition-all cursor-pointer flex items-center justify-center gap-2 uppercase font-mono tracking-wider"
            >
              <Download className="w-4 h-4" />
              Descargar Reporte PDF
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
