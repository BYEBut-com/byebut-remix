'use client';

import { Store } from 'lucide-react';
import { OrgVerticalDashboard } from '@/components/dashboard/OrgVerticalDashboard';
import { VerticalMetricsPanel } from '@/components/dashboard/OfficeMetricsPanel';
import { VerticalSpecificsPanel } from '@/components/dashboard/VerticalSpecificsPanel';
import { DashboardAvatar } from '@/components/avatar3d/DashboardAvatar';

export default function RetailDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Store className="w-6 h-6 text-orange-400" />
          <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Retail</h1>
        </div>
        <p className="text-slate-400 mt-1">
          Puntos de venta, dispositivos en tienda y métricas de sostenibilidad
        </p>
      </div>

      <VerticalMetricsPanel
        endpoint="/api/v1/retail/metrics"
        title="Métricas del punto de venta"
        subtitle="Datos reales de tu organización — pantalla, carbono, flota"
      />

      <VerticalSpecificsPanel vertical="retail" />

      <OrgVerticalDashboard verticalLabel="retail" />

      <DashboardAvatar vertical="retail" />
    </div>
  );
}
