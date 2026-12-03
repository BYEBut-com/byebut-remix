'use client';

import Link from 'next/link';
import { useSubscription } from '@/hooks/useSubscription';
import ModulePaywall from '@/components/dashboard/ModulePaywall';
import CarbonEnterpriseDashboard from '@/components/dashboard/carbon/CarbonEnterpriseDashboard';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';

export default function CarbonDashboardPage() {
  const { subscription, isLoading } = useSubscription();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-slate-400 text-sm">
        Cargando…
      </div>
    );
  }

  if (!subscription.hasActiveSubscription) {
    return <ModulePaywall moduleName="Carbon Enterprise Dashboard" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link
          href="/dashboard/carbon/activities"
          className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
        >
          Inventario de emisiones de la organización →
        </Link>
      </div>
      <CarbonEnterpriseDashboard />
      <ForecastPanel
        domain="EnergySystems"
        title="Proyección de generación y costos energéticos"
      />
    </div>
  );
}
