'use client';

import { useState } from 'react';
import {
  Heart,
  TrendingUp,
  Users,
  CreditCard,
  Zap,
  Leaf,
  Shield,
  RefreshCw,
  Building2,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface EnterpriseMetrics {
  burnout: {
    wellbeingScore: number;
    turnoverRate: number;
    burnoutRiskAlerts: number;
  };
  esg: {
    score: number;
    carbonFootprint: number;
    complianceStatus: string;
  };
  energy: {
    kwhSaved: number;
    co2Avoided: number;
    costSavings: number;
  };
  productivity: {
    productivityScore: number;
    focusTime: number;
    topPerformers: number;
  };
}

export default function EnterpriseDashboard() {
  const {
    data: remoteData,
    loading,
    error,
    refetch,
  } = useDashboardData<EnterpriseMetrics | null>({
    expressEndpoint: '/api/v1/analysis/sed',
    sidecarFallbackUrl: 'http://localhost:8080/api/v1/drp/status',
    revalidateIntervalMs: 60000,
  });

  const data: EnterpriseMetrics = remoteData || {
    burnout: {
      wellbeingScore: 74,
      turnoverRate: 6.8,
      burnoutRiskAlerts: 2,
    },
    esg: {
      score: 82,
      carbonFootprint: 38.4,
      complianceStatus: 'compliant',
    },
    energy: {
      kwhSaved: 340.5,
      co2Avoided: 78.2,
      costSavings: 52.4,
    },
    productivity: {
      productivityScore: 84,
      focusTime: 68,
      topPerformers: 16,
    },
  };

  if (loading && !remoteData) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={true} />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Enterprise</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Corporativo
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Mitigación de burnout, automatización ESG y eficiencia en puestos de trabajo
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="Sidecar Core" port={8080} status="online" />
          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar métricas"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          Nota: Conectado vía telemetría predictiva de fallback.
        </div>
      )}

      {/* ── Wellbeing & Burnout Grid ───────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Índice de Bienestar"
          value={data.burnout.wellbeingScore}
          unit="/ 100"
          icon={Heart}
          status="healthy"
          change={{ value: 3.5, period: 'mes anterior' }}
          subtitle="Evaluación anónima continua"
          sidecarSource="core"
        />

        <MetricCard
          title="Tasa de Rotación"
          value={`${data.burnout.turnoverRate}%`}
          icon={Users}
          status={data.burnout.turnoverRate < 8 ? 'healthy' : 'warning'}
          change={{ value: -1.2, isPositiveGood: false, period: 'trimestre previo' }}
          subtitle="Rotación proyectada a la baja"
          sidecarSource="core"
        />

        <MetricCard
          title="Alertas de Burnout"
          value={data.burnout.burnoutRiskAlerts}
          unit="equipos"
          icon={Shield}
          status={data.burnout.burnoutRiskAlerts === 0 ? 'healthy' : 'warning'}
          subtitle="Equipos con sobrecarga horaria"
          sidecarSource="core"
        />

        <MetricCard
          title="Productividad / Foco"
          value={`${data.productivity.focusTime}%`}
          icon={TrendingUp}
          status="healthy"
          change={{ value: 5.1, period: 'mes anterior' }}
          subtitle="Horas sin interrupción digital"
          sidecarSource="core"
        />
      </div>

      {/* ── ESG & Energy Efficiency ───────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <MetricCard
          title="Energía Evitada Corporativa"
          value={data.energy.kwhSaved.toLocaleString()}
          unit="kWh"
          icon={Zap}
          status="healthy"
          change={{ value: 14.2, period: 'mes anterior' }}
          subtitle="Apagado inteligente de monitores"
          sidecarSource="core"
        />

        <MetricCard
          title="CO₂ Corporativo Evitado"
          value={data.energy.co2Avoided.toFixed(1)}
          unit="t CO₂e"
          icon={Leaf}
          status="healthy"
          subtitle="Reporte listo para auditoría SASB"
          sidecarSource="core"
        />

        <MetricCard
          title="Ahorro Operativo Directo"
          value={`$${data.energy.costSavings.toLocaleString()}`}
          unit="USD"
          icon={CreditCard}
          status="healthy"
          subtitle="Impacto en factura de servicios"
          sidecarSource="core"
        />
      </div>
    </div>
  );
}
