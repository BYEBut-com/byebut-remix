'use client';

import React, { useState } from 'react';
import {
  TrendingUp,
  Users,
  DollarSign,
  ArrowUpRight,
  Plus,
  Download,
  Share2,
  RefreshCw,
  Sparkles,
  BarChart3,
  Layers,
  Zap,
} from 'lucide-react';
import { MarketingCard } from './MarketingCard';
import { MarketingTable } from './MarketingTable';

/**
 * Propiedades del componente MarketingDashboard.
 */
interface MarketingDashboardProps {
  initialData?: {
    totalRevenue: number;
    activeCampaigns: number;
    conversionRate: number;
    totalLeads: number;
  };
}

/**
 * Componente principal de visualización del Marketing Hub de ByeBut.
 * Integra métricas clave, gráficos y tablas de control orientadas a HubSpot Marketing Hub.
 */
export function MarketingDashboard({ initialData }: MarketingDashboardProps) {
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'campaigns' | 'automation'>('overview');

  const stats = {
    totalRevenue: initialData?.totalRevenue ?? 48250,
    activeCampaigns: initialData?.activeCampaigns ?? 12,
    conversionRate: initialData?.conversionRate ?? 4.8,
    totalLeads: initialData?.totalLeads ?? 14280,
  };

  const handleRefresh = async () => {
    setLoading(true);
    // Simulación de recarga de datos asíncrona conectada con Supabase / HubSpot API
    await new Promise((resolve) => setTimeout(resolve, 600));
    setLoading(false);
  };

  return (
    <div className="space-y-8">
      {/* Barra de pestañas y controles secundarios */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900/60 p-2 rounded-xl border border-slate-800">
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800/80">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-md text-xs font-medium transition-all ${
              activeTab === 'overview'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            Resumen General
          </button>
          <button
            onClick={() => setActiveTab('campaigns')}
            className={`px-4 py-2 rounded-md text-xs font-medium transition-all ${
              activeTab === 'campaigns'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            Campañas Activas
          </button>
          <button
            onClick={() => setActiveTab('automation')}
            className={`px-4 py-2 rounded-md text-xs font-medium transition-all ${
              activeTab === 'automation'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            Automatizaciones
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-xs font-medium transition-colors border border-slate-700/60 disabled:opacity-50"
            title="Sincronizar con HubSpot"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sincronizar Hub</span>
          </button>
          <button
            onClick={() => alert('Exportando reporte analítico de marketing...')}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-xs font-medium transition-colors border border-slate-700/60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {/* Grid de KPIs principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MarketingCard
          title="Ingresos Atribuidos"
          value={`$${stats.totalRevenue.toLocaleString()}`}
          change="+14.2%"
          trend="up"
          icon={<DollarSign className="w-5 h-5 text-emerald-400" />}
          description="vs. mes anterior"
        />
        <MarketingCard
          title="Campañas Activas"
          value={stats.activeCampaigns.toString()}
          change="+2 nuevas"
          trend="up"
          icon={<Zap className="w-5 h-5 text-amber-400" />}
          description="Sincronizadas con HubSpot"
        />
        <MarketingCard
          title="Tasa de Conversión"
          value={`${stats.conversionRate}%`}
          change="+0.8%"
          trend="up"
          icon={<TrendingUp className="w-5 h-5 text-blue-400" />}
          description="Promedio multicanal"
        />
        <MarketingCard
          title="Leads Totales"
          value={stats.totalLeads.toLocaleString()}
          change="+1,240"
          trend="up"
          icon={<Users className="w-5 h-5 text-purple-400" />}
          description="Capturados este mes"
        />
      </div>

      {/* Sección central: Gráfico simulado / Resumen dinámico según pestaña */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-900/40 rounded-2xl p-6 border border-slate-800/80 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-200">Rendimiento de Canales</h2>
              <p className="text-xs text-slate-400">
                Distribución de tráfico e inversión publicitaria actual
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-medium border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              En vivo vía HubSpot
            </span>
          </div>

          {/* Gráfico visual simulado con barras modernas */}
          <div className="space-y-4 pt-2">
            {[
              {
                label: 'Inbound Marketing & Blog',
                value: 85,
                amount: '$18,400',
                color: 'bg-emerald-500',
              },
              {
                label: 'Campañas de Email Automatizadas',
                value: 68,
                amount: '$12,150',
                color: 'bg-blue-500',
              },
              {
                label: 'Paid Search & Social Ads',
                value: 52,
                amount: '$9,800',
                color: 'bg-indigo-500',
              },
              {
                label: 'Referidos & Alianzas Estratégicas',
                value: 40,
                amount: '$7,900',
                color: 'bg-purple-500',
              },
            ].map((item, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">{item.label}</span>
                  <span className="text-slate-400 font-mono">{item.amount}</span>
                </div>
                <div className="h-2.5 w-full bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                  <div
                    className={`h-full rounded-full ${item.color} transition-all duration-1000 ease-out`}
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span>Última sincronización: Hace 3 minutos</span>
            <button className="text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1">
              Ver reporte detallado <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panel lateral de automatización y alertas */}
        <div className="bg-slate-900/40 rounded-2xl p-6 border border-slate-800/80 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-200">Acciones Recomendadas</h2>
            <Sparkles className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="space-y-3">
            {[
              {
                title: 'Optimizar secuencia de bienvenida',
                category: 'Email Marketing',
                impact: 'Alto impacto',
                badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
              },
              {
                title: 'Ajustar puja en palabras clave enterprise',
                category: 'Paid Media',
                impact: 'Medio impacto',
                badgeBg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
              },
              {
                title: 'Revisar formulario de conversión en Landing B2B',
                category: 'CRO',
                impact: 'Urgente',
                badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
              },
            ].map((rec, index) => (
              <div
                key={index}
                className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2 hover:border-slate-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-slate-400">{rec.category}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${rec.badgeBg}`}>
                    {rec.impact}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-200 group-hover:text-emerald-400 transition-colors">
                  {rec.title}
                </p>
              </div>
            ))}
          </div>

          <button
            onClick={() => alert('Generando nueva campaña asistida...')}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-medium shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Nueva Campaña</span>
          </button>
        </div>
      </div>

      {/* Tabla detallada de elementos / campañas de marketing */}
      <div className="bg-slate-900/40 rounded-2xl p-6 border border-slate-800/80 backdrop-blur-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-200">
              Listado de Activos de Marketing
            </h2>
            <p className="text-xs text-slate-400">
              Gestión centralizada de campañas, landings y flujos automatizados
            </p>
          </div>
        </div>

        <MarketingTable />
      </div>
    </div>
  );
}
