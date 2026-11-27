'use client';

import { Landmark } from 'lucide-react';
import { OrgVerticalDashboard } from '@/components/dashboard/OrgVerticalDashboard';
import { VerticalMetricsPanel } from '@/components/dashboard/OfficeMetricsPanel';
import { VerticalSpecificsPanel } from '@/components/dashboard/VerticalSpecificsPanel';
import { DashboardAvatar } from '@/components/avatar3d/DashboardAvatar';

export default function GovernmentDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Landmark className="w-6 h-6 text-cyan-400" />
          <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Gobierno</h1>
        </div>
        <p className="text-slate-400 mt-1">
          Salud pública, impacto comunitario y reportes de transparencia
        </p>
      </div>

      <VerticalMetricsPanel
        endpoint="/api/v1/government/metrics"
        title="Métricas del programa público"
        subtitle="Datos reales de tu organización — impacto, pantalla, carbono"
      />

      <VerticalSpecificsPanel vertical="government" />

      <OrgVerticalDashboard verticalLabel="de gobierno" />

      <DashboardAvatar vertical="government" />
    </div>
  );
}
