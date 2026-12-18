'use client';

import { useSubscription } from '@/hooks/useSubscription';
import ModulePaywall from '@/components/dashboard/ModulePaywall';
import { CarbonHubDashboard } from '@/components/carbon/CarbonHubDashboard';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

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
    <>
      <CarbonHubDashboard />
      <div className="px-6 pb-6">
        <ComplianceDisclaimer
          vertical="Carbon"
          note="Las estimaciones de huella de carbono no constituyen certificación ni verificación oficial de emisiones."
        />
      </div>
    </>
  );
}
