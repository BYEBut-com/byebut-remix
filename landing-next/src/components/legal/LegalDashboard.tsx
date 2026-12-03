'use client';

import React from 'react';
import {
  FileText,
  ShieldCheck,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  Users,
  Activity,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { LegalCard } from './LegalCard';

interface LegalDashboardProps {
  metrics?: {
    totalContracts: number;
    pendingClaims: number;
    riskScore: number;
    complianceRate: number;
  };
}

/**
 * Componente principal de resumen y KPIs para el Legal Hub.
 * Muestra métricas clave conectadas con el motor de FactCheck de ByeBut.
 */
export function LegalDashboard({ metrics }: LegalDashboardProps) {
  const defaultMetrics = {
    totalContracts: 142,
    pendingClaims: 8,
    riskScore: 94.2,
    complianceRate: 98.7,
    ...metrics,
  };

  return (
    <div className="space-y-6">
      {/* Tarjetas de Métricas Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <LegalCard
          title="Contratos Analizados"
          value={defaultMetrics.totalContracts.toString()}
          change="+12% este mes"
          trend="up"
          icon={<FileText className="w-5 h-5 text-indigo-400" />}
        />
        <LegalCard
          title="Reclamos FactCheck"
          value={defaultMetrics.pendingClaims.toString()}
          change="3 requieren revisión"
          trend="neutral"
          icon={<AlertTriangle className="w-5 h-5 text-amber-400" />}
        />
        <LegalCard
          title="Índice de Seguridad"
          value={`${defaultMetrics.riskScore}%`}
          change="+1.5% vs. período anterior"
          trend="up"
          icon={<ShieldCheck className="w-5 h-5 text-emerald-400" />}
        />
        <LegalCard
          title="Tasa de Compliance"
          value={`${defaultMetrics.complianceRate}%`}
          change="Óptimo"
          trend="up"
          icon={<CheckCircle2 className="w-5 h-5 text-cyan-400" />}
        />
      </div>

      {/* Sección de Actividad Reciente y Gráficos Simulados */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-6 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-100">
                Evolución de Verificaciones Legales
              </h3>
              <p className="text-sm text-slate-400">
                Volumen de contratos y reclamos procesados por FactCheck
              </p>
            </div>
            <div className="flex items-center gap-2 bg-slate-800/80 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300">
              <Activity className="w-3.5 h-3.5 text-indigo-400" />
              <span>Tiempo real</span>
            </div>
          </div>

          {/* Gráfico de barras simulado con CSS */}
          <div className="h-64 flex items-end justify-between gap-2 pt-8 px-2 border-b border-slate-800/60 pb-2">
            {[45, 60, 35, 80, 95, 70, 85, 110, 90, 125, 140, 155].map((val, idx) => (
              <div key={idx} className="w-full flex flex-col items-center gap-2 group">
                <div
                  className="w-full bg-gradient-to-t from-indigo-600 to-indigo-400 rounded-t transition-all duration-300 group-hover:from-indigo-500 group-hover:to-indigo-300"
                  style={{ height: `${(val / 160) * 100}%` }}
                />
                <span className="text-[10px] text-slate-500 font-mono">{idx + 1}M</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between mt-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" /> Contratos procesados
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Auditoría OK
            </span>
          </div>
        </div>

        {/* Panel lateral de Alertas Legales */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 backdrop-blur-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-100">Alertas Activas</h3>
              <span className="bg-amber-500/10 text-amber-400 text-xs px-2.5 py-0.5 rounded-full border border-amber-500/20 font-medium">
                3 pendientes
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-slate-800/40 border border-slate-800 rounded-lg hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Cláusula de confidencialidad vencida
                  </span>
                  <span className="text-[10px] text-amber-400 font-mono">Hace 2h</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Proveedor: TechSolutions S.A.</p>
              </div>

              <div className="p-3 bg-slate-800/40 border border-slate-800 rounded-lg hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Discrepancia en FactCheck de términos
                  </span>
                  <span className="text-[10px] text-red-400 font-mono">Hace 5h</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Contrato #9921-B</p>
              </div>

              <div className="p-3 bg-slate-800/40 border border-slate-800 rounded-lg hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Firma pendiente de Directorio
                  </span>
                  <span className="text-[10px] text-indigo-400 font-mono">Ayer</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Acuerdo Marco Q3</p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 mt-4">
            <button className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5">
              <span>Ver todas las alertas</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
