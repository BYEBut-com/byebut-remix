import { FintechHubDashboard } from '@/components/fintech/FintechHubDashboard';
import { DuoAuditBadge } from '@/components/duo/DuoAuditBadge';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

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
      <div className="px-6 pb-6">
        <ComplianceDisclaimer
          vertical="Fintech"
          note="Las métricas de riesgo y scoring son estimaciones del modelo, no una evaluación crediticia regulada."
        />
      </div>
    </div>
  );
}
