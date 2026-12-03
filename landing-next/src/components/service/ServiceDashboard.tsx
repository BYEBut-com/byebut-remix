'use client';

import React from 'react';
import {
  LifeBuoy,
  Users,
  DollarSign,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';

interface KPIData {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
  icon: React.ElementType;
}

interface ServiceDashboardProps {
  kpis: KPIData[];
  onRefresh?: () => void;
}

export function ServiceDashboard({ kpis, onRefresh }: ServiceDashboardProps) {
  return (
    <div className="space-y-6">
      {/* Cabecera del panel */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-900/50 border border-slate-800 p-6 rounded-2xl backdrop-blur-sm">
        <div>
          <div className="flex items-center gap-2 text-primary font-medium text-sm mb-1">
            <Sparkles className="w-4 h-4" />
            <span>HubSpot Service Hub Integrado</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Panel General de Soporte</h1>
          <p className="text-slate-400 text-sm mt-1">
            Monitoreá el rendimiento de tus tickets, satisfacción del cliente y métricas de
            resolución en tiempo real.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Grilla de KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, index) => {
          const Icon = kpi.icon;
          const isPositive = kpi.trend === 'up';

          return (
            <div
              key={index}
              className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-400">{kpi.title}</span>
                <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/50 text-primary">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-white">{kpi.value}</span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg ${
                    isPositive
                      ? 'text-emerald-400 bg-emerald-950/50 border border-emerald-900/50'
                      : 'text-rose-400 bg-rose-950/50 border border-rose-900/50'
                  }`}
                >
                  {isPositive ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {kpi.change}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sección de rendimiento y estado del servicio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-900/40 border border-slate-800/80 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Rendimiento Histórico de Tickets</h3>
              <span className="text-xs font-medium text-slate-400 bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
                Últimos 30 días
              </span>
            </div>
            <div className="h-64 flex items-center justify-center border border-dashed border-slate-800 rounded-xl bg-slate-950/30">
              <div className="text-center">
                <TrendingUp className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-400">
                  Gráfico interactivo sincronizado con HubSpot API v3
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Los datos se actualizan automáticamente cada 5 minutos.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between text-xs text-slate-500 pt-4 border-t border-slate-800/60">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" /> Sincronización segura por OAuth2
            </span>
            <span>Estado: Operativo 99.9%</span>
          </div>
        </div>

        <div className="bg-slate-900/40 border border-slate-800/80 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white mb-2">Acceso Rápido HubSpot</h3>
            <p className="text-slate-400 text-sm mb-6">
              Herramientas y accesos directos configurados para tu organización.
            </p>

            <div className="space-y-3">
              <div className="p-3 bg-slate-950/40 border border-slate-800 rounded-xl flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-white">Autoservicio IA</h4>
                  <p className="text-xs text-slate-400">Bots de respuesta rápida activos</p>
                </div>
              </div>

              <div className="p-3 bg-slate-950/40 border border-slate-800 rounded-xl flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-white">Asignación Automática</h4>
                  <p className="text-xs text-slate-400">Balanceo de carga por seniority</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800/60">
            <a
              href="https://app.hubspot.com"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-primary hover:bg-primary/90 text-white font-medium text-sm rounded-xl transition-colors shadow-lg shadow-primary/20"
            >
              <span>Abrir HubSpot Service Hub</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
