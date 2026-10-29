'use client';

import { useState } from 'react';
import {
  Users,
  BookOpen,
  Heart,
  Zap,
  Leaf,
  Shield,
  Monitor,
  RefreshCw,
  GraduationCap,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface SchoolMetrics {
  studentWellbeing: {
    focusScore: number;
    screenTimeVsStudy: number;
    curfewCompliance: number;
  };
  deviceManagement: {
    totalDevices: number;
    devicesOnline: number;
    devicesOffline: number;
  };
  energySavings: {
    kwhSaved: number;
    co2Avoided: number;
    costSavings: number;
  };
}

export default function SchoolDashboard() {
  const {
    data: remoteData,
    loading,
    error,
    refetch,
  } = useDashboardData<SchoolMetrics | null>({
    expressEndpoint: '/api/v1/drp/status',
    sidecarFallbackUrl: 'http://localhost:8080/api/v1/drp/status',
    revalidateIntervalMs: 60000,
  });

  const data: SchoolMetrics = remoteData || {
    studentWellbeing: {
      focusScore: 82,
      screenTimeVsStudy: 74,
      curfewCompliance: 89,
    },
    deviceManagement: {
      totalDevices: 450,
      devicesOnline: 423,
      devicesOffline: 27,
    },
    energySavings: {
      kwhSaved: 168.4,
      co2Avoided: 38.6,
      costSavings: 24.2,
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
            <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Educativo</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Escuelas
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Gestión de dispositivos en aula, atención estudiantil y ahorro en campus
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="Campus Guard" port={8080} status="online" />
          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar métricas escolares"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Metrics Grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Foco en Clases"
          value={data.studentWellbeing.focusScore}
          unit="/ 100"
          icon={GraduationCap}
          status="healthy"
          change={{ value: 6.2, period: 'semana previa' }}
          subtitle="Índice de retención pedagógica"
          sidecarSource="core"
        />

        <MetricCard
          title="Dispositivos Protegidos"
          value={data.deviceManagement.devicesOnline}
          unit={`/ ${data.deviceManagement.totalDevices}`}
          icon={Monitor}
          status="healthy"
          subtitle="Tablets y laptops bajo filtro"
          sidecarSource="core"
        />

        <MetricCard
          title="Cumplimiento Horario"
          value={`${data.studentWellbeing.curfewCompliance}%`}
          icon={Shield}
          status="healthy"
          change={{ value: 3.1, period: 'mes anterior' }}
          subtitle="Respeto de descansos pactados"
          sidecarSource="core"
        />

        <MetricCard
          title="Ahorro Campus"
          value={`$${data.energySavings.costSavings}`}
          unit="USD"
          icon={Zap}
          status="healthy"
          subtitle={`${data.energySavings.kwhSaved} kWh ahorrados`}
          sidecarSource="core"
        />
      </div>
    </div>
  );
}
