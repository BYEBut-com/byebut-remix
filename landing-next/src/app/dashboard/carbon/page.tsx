'use client';

import { useSubscription } from '@/hooks/useSubscription';
import ModulePaywall from '@/components/dashboard/ModulePaywall';
import CarbonEnterpriseDashboard from '@/components/dashboard/carbon/CarbonEnterpriseDashboard';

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

  return <CarbonEnterpriseDashboard />;
}
