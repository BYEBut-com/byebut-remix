import { AgroHubDashboard } from '@/components/agro/AgroHubDashboard';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

export default function AgroDashboardPage() {
  return (
    <>
      <AgroHubDashboard />
      <div className="px-6 pb-6">
        <ComplianceDisclaimer vertical="Agro" />
      </div>
    </>
  );
}
