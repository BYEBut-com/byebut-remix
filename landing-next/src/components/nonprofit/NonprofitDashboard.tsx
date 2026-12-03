'use client';

import React from 'react';
import {
  Users,
  DollarSign,
  Leaf,
  TrendingUp,
  ArrowUpRight,
  ShieldCheck,
  Activity,
  Award,
} from 'lucide-react';

interface DashboardKpis {
  totalBeneficiaries: number;
  monthlyDonationsUsd: number;
  carbonOffsetTons: number;
  esgComplianceScore: number;
}

interface NonprofitDashboardProps {
  kpis: DashboardKpis;
}

/**
 * Componente principal de visualización de KPIs e indicadores clave
 * para el Nonprofit Hub de ByeBut.
 */
export function NonprofitDashboard({ kpis }: NonprofitDashboardProps) {
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatNumber = (num: number): string => {
    return new Intl.NumberFormat('es-AR').format(num);
  };

  return (
    <div className="space-y-6">
      {/* Grid de KPIs principales */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Tarjeta 1: Beneficiarios */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 backdrop-blur-sm transition-all hover:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-400">Beneficiarios Totales</span>
            <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-2xl font-bold tracking-tight text-zinc-100">
              {formatNumber(kpis.totalBeneficiaries)}
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-400">
              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
              +12.4% este mes
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Comunidades activas en la red</p>
        </div>

        {/* Tarjeta 2: Donaciones / Ingresos */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 backdrop-blur-sm transition-all hover:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-400">Fondos Canales ESG</span>
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-400">
              <DollarSign className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-2xl font-bold tracking-tight text-zinc-100">
              {formatCurrency(kpis.monthlyDonationsUsd)}
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-400">
              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
              +8.1%
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Recaudación mensual auditada</p>
        </div>

        {/* Tarjeta 3: Compensación de Carbono */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 backdrop-blur-sm transition-all hover:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-400">Compensación Carbono</span>
            <div className="rounded-lg bg-teal-500/10 p-2.5 text-teal-400">
              <Leaf className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-2xl font-bold tracking-tight text-zinc-100">
              {kpis.carbonOffsetTons}{' '}
              <span className="text-sm font-normal text-zinc-400">ton CO2</span>
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-400">
              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
              +24.0%
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Métrica vinculada a Carbon Hub</p>
        </div>

        {/* Tarjeta 4: Score ESG */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 backdrop-blur-sm transition-all hover:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-400">Compliance ESG</span>
            <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-2xl font-bold tracking-tight text-zinc-100">
              {kpis.esgComplianceScore}%
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-400">
              <Award className="mr-1 h-3.5 w-3.5" />
              Nivel A+
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">Auditoría transparente on-chain</p>
        </div>
      </div>

      {/* Sección secundaria: Resumen visual de impacto */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 lg:col-span-2">
          <div className="flex items-center justify-between pb-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                Evolución de Impacto Solidario
              </h3>
              <p className="text-sm text-zinc-400">
                Tendencia histórica de proyectos activos e inversión social.
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center rounded-full bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">
                <Activity className="mr-1.5 h-3 w-3 text-emerald-400" /> Tiempo Real
              </span>
            </div>
          </div>

          <div className="flex h-64 w-full items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-950/40">
            <div className="text-center">
              <TrendingUp className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-2 text-sm text-zinc-400">
                Gráfico interactivo de impacto ESG / Carbon
              </p>
              <p className="text-xs text-zinc-600">
                Sincronizado con los reportes trimestrales de la organización
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h3 className="text-base font-semibold text-zinc-100">Estado de Alianzas</h3>
          <p className="mt-1 text-sm text-zinc-400">Distribución de iniciativas por categoría.</p>

          <div className="mt-6 space-y-4">
            <div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-300">Forestación y Carbono</span>
                <span className="font-medium text-zinc-100">45%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full rounded-full bg-teal-500" style={{ width: '45%' }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-300">Desarrollo Comunitario</span>
                <span className="font-medium text-zinc-100">30%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: '30%' }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-300">Educación e Inclusión</span>
                <span className="font-medium text-zinc-100">25%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full rounded-full bg-amber-500" style={{ width: '25%' }} />
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-lg bg-zinc-950/60 p-4 border border-zinc-800/80">
            <p className="text-xs text-zinc-400 leading-relaxed">
              Las métricas se consolidan automáticamente mediante los conectores API de ByeBut ESG.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
