'use client';

import React from 'react';
import {
  Zap,
  Activity,
  TrendingUp,
  ShieldCheck,
  BatteryCharging,
  ArrowUpRight,
  Gauge,
} from 'lucide-react';
import { EnergyCard } from './EnergyCard';

/**
 * Propiedades para el componente EnergyDashboard.
 */
export interface EnergyDashboardProps {
  /**
   * Identificador opcional para la organización actual.
   */
  orgId?: string;
}

/**
 * Componente principal del panel de control de energía (Energy Hub).
 * Muestra KPIs en tiempo real, estado de flotas (tv-fleet) y integración con BEDS.
 */
export function EnergyDashboard({
  orgId = 'org_default',
}: EnergyDashboardProps): React.JSX.Element {
  // Datos simulados de KPIs para el dashboard energético
  const kpis = [
    {
      title: 'Consumo Energético Total',
      value: '42,850 kWh',
      change: '+12.4%',
      trend: 'up' as const,
      icon: <Zap className="h-5 w-5 text-yellow-400" />,
      description: 'vs. mes anterior (BEDS Sync)',
    },
    {
      title: 'Eficiencia de Flota (tv-fleet)',
      value: '94.2%',
      change: '+2.1%',
      trend: 'up' as const,
      icon: <Gauge className="h-5 w-5 text-emerald-400" />,
      description: 'Optimización activa de recarga',
    },
    {
      title: 'Emisiones Evitadas (CO2)',
      value: '18.4 T',
      change: '+18.5%',
      trend: 'up' as const,
      icon: <ShieldCheck className="h-5 w-5 text-cyan-400" />,
      description: 'Créditos verdes acumulados',
    },
    {
      title: 'Estado del Sistema BEDS',
      value: 'Operativo',
      change: '100% uptime',
      trend: 'neutral' as const,
      icon: <BatteryCharging className="h-5 w-5 text-indigo-400" />,
      description: 'Sincronización en tiempo real',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Grilla de KPIs principales */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi, index) => (
          <EnergyCard
            key={index}
            title={kpi.title}
            value={kpi.value}
            change={kpi.change}
            trend={kpi.trend}
            icon={kpi.icon}
            description={kpi.description}
          />
        ))}
      </div>

      {/* Sección central: Gráfico simulado y métricas de tv-fleet */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 backdrop-blur-md lg:col-span-2">
          <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
            <div>
              <h3 className="text-lg font-semibold text-neutral-100">
                Curva de Demanda y Carga BEDS
              </h3>
              <p className="text-sm text-neutral-400">
                Monitoreo en tiempo real de consumo y picos de red
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 mr-1.5 animate-pulse" />
                En vivo
              </span>
            </div>
          </div>

          {/* Simulación visual de gráfico de barras / ondas */}
          <div className="mt-6 h-64 flex items-end justify-between gap-2 pt-8">
            {[45, 60, 35, 80, 95, 70, 85, 65, 50, 75, 90, 60, 45, 85, 100, 80, 65].map(
              (val, idx) => (
                <div key={idx} className="w-full flex flex-col items-center gap-2 group">
                  <div
                    className="w-full bg-gradient-to-t from-emerald-600/30 to-emerald-400 rounded-t-sm transition-all duration-300 group-hover:from-emerald-600 group-hover:to-emerald-300"
                    style={{ height: `${val}%` }}
                  />
                  <span className="text-[10px] text-neutral-500">{idx * 2}:00</span>
                </div>
              )
            )}
          </div>
        </div>

        {/* Panel lateral: Alertas y recomendaciones de tv-fleet */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 backdrop-blur-md flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-semibold text-neutral-100 mb-1">Optimización tv-fleet</h3>
            <p className="text-sm text-neutral-400 mb-4">Acciones automatizadas sugeridas por IA</p>

            <div className="space-y-3">
              <div className="rounded-lg border border-neutral-800 bg-neutral-950/40 p-3.5 transition-colors hover:border-neutral-700">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2">
                    <Activity className="h-4 w-4 text-yellow-400 mt-0.5" />
                    <span className="text-sm font-medium text-neutral-200">Recarga diferida</span>
                  </div>
                  <span className="text-xs text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded">
                    Ahorro 14%
                  </span>
                </div>
                <p className="mt-1 text-xs text-neutral-400">
                  Desplazar la carga de 15 unidades al valle nocturno.
                </p>
              </div>

              <div className="rounded-lg border border-neutral-800 bg-neutral-950/40 p-3.5 transition-colors hover:border-neutral-700">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2">
                    <TrendingUp className="h-4 w-4 text-emerald-400 mt-0.5" />
                    <span className="text-sm font-medium text-neutral-200">Balanceo BEDS</span>
                  </div>
                  <span className="text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                    Óptimo
                  </span>
                </div>
                <p className="mt-1 text-xs text-neutral-400">
                  Distribución de carga estable en nodos principales.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => alert('Sincronización forzada con BEDS iniciada.')}
              className="w-full rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-sm font-medium py-2.5 px-4 transition-colors flex items-center justify-center space-x-2"
            >
              <span>Ejecutar Diagnóstico BEDS</span>
              <ArrowUpRight className="h-4 w-4 text-neutral-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
