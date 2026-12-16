'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';
import { DuoAuditBadge } from '@/components/duo/DuoAuditBadge';

export default function ApiPage() {
  return (
    <div className="space-y-6">
      <div className="flex justify-end px-6 pt-4">
        <DuoAuditBadge
          taskId="api-integration-audit"
          taskType="duo_analysis"
          label="Auditar integración con Dúo"
        />
      </div>
      <TierBHubDashboard
        config={{
          verticalKey: 'api',
          title: 'Hub API & Integraciones',
          subtitle: 'Endpoints, webhooks, integraciones de terceros y consumo programático.',
          itemLabel: 'Integraciones',
          categories: [
            { value: 'webhook', label: 'Webhook' },
            { value: 'conector', label: 'Conector ERP/CRM' },
            { value: 'endpoint', label: 'Endpoint custom' },
          ],
          monetizationNote: 'Acceso API por volumen y planes Data API disponibles en /pricing.',
        }}
      />
    </div>
  );
}
