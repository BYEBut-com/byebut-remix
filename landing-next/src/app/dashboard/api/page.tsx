'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function ApiPage() {
  return (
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
  );
}
