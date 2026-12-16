import { FintechHubDashboard } from '@/components/fintech/FintechHubDashboard';
import { DuoAuditBadge } from '@/components/duo/DuoAuditBadge';

export default function FintechDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex justify-end px-6 pt-4">
        <DuoAuditBadge
          taskId="fintech-compliance-audit"
          taskType="duo_security"
          label="Auditar compliance con Dúo"
        />
      </div>
      <FintechHubDashboard />
    </div>
  );
}
