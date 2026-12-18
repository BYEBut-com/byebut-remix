import { EnergyHubDashboard } from '@/components/energy/EnergyHubDashboard';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

export default function EnergyDashboardPage() {
  return (
    <>
      <EnergyHubDashboard />
      <div className="px-6 pb-6">
        <ComplianceDisclaimer vertical="Energía" />
      </div>
    </>
  );
}
