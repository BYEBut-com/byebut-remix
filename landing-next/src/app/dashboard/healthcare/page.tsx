'use client';

import { useState } from 'react';
import {
  Heart,
  Activity,
  Leaf,
  Zap,
  Monitor,
  ShieldAlert,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface HealthcareMetrics {
  patientWellbeing: {
    patientSatisfaction: number;
    recoveryRate: number;
    digitalHygieneCompliance: number;
  };
  staffBurnout: {
    staffWellbeingScore: number;
    turnoverRate: number;
    burnoutRiskAlerts: number;
  };
  energy: {
    kwhSaved: number;
    co2Avoided: number;
    costSavings: number;
  };
}

export default function HealthcareDashboard() {
  const {
    data: remoteData,
    loading,
    error,
    refetch,
  } = useDashboardData<HealthcareMetrics | null>({
    expressEndpoint: '/api/v1/dashboard/healthcare',
    sidecarFallbackUrl: 'http://localhost:8080/api/v1/dashboard/healthcare',
    revalidateIntervalMs: 30000,
  });

  const data: HealthcareMetrics = remoteData || {
    patientWellbeing: {
      patientSatisfaction: 84,
      recoveryRate: 88,
      digitalHygieneCompliance: 79,
    },
    staffBurnout: {
      staffWellbeingScore: 71,
      turnoverRate: 8.5,
      burnoutRiskAlerts: 2,
    },
    energy: {
      kwhSaved: 420.8,
      co2Avoided: 96.4,
      costSavings: 64.2,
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
            <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Healthcare</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Salud
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Higiene digital de pacientes, bienestar del cuerpo médico y eficiencia clínica
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="Hospital Sentinel" port={8080} status="online" />
          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar métricas hospitalarias"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Metrics Grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Satisfacción del Paciente"
          value={`${data.patientWellbeing.patientSatisfaction}%`}
          icon={Heart}
          status="healthy"
          change={{ value: 4.8, period: 'mes anterior' }}
          subtitle="Descanso sin polución de luz azul"
          sidecarSource="core"
        />

        <MetricCard
          title="Bienestar del Personal"
          value={data.staffBurnout.staffWellbeingScore}
          unit="/ 100"
          icon={Stethoscope}
          status={data.staffBurnout.staffWellbeingScore > 70 ? 'healthy' : 'warning'}
          subtitle="Monitoreo de fatiga de guardia"
          sidecarSource="core"
        />

        <MetricCard
          title="Alertas de Fatiga"
          value={data.staffBurnout.burnoutRiskAlerts}
          unit="médicos"
          icon={ShieldAlert}
          status={data.staffBurnout.burnoutRiskAlerts === 0 ? 'healthy' : 'warning'}
          subtitle="Intervención temprana sugerida"
          sidecarSource="core"
        />

        <MetricCard
          title="Mitigación Clínica"
          value={`$${data.energy.costSavings}`}
          unit="USD"
          icon={Zap}
          status="healthy"
          subtitle={`${data.energy.kwhSaved} kWh ahorrados`}
          sidecarSource="core"
        />
      </div>
    </div>
  );
}
