'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function SalesPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'sales',
        title: 'Hub Ventas & Pipeline',
        subtitle: 'Oportunidades comerciales, cuentas clave y seguimiento de cierres.',
        itemLabel: 'Oportunidades',
        categories: [
          { value: 'lead', label: 'Lead calificado' },
          { value: 'propuesta', label: 'Propuesta enviada' },
          { value: 'cierre', label: 'Cierre / Contrato' },
        ],
        forecastDomain: 'Economics',
        forecastTitle: 'Proyección de Ventas',
        forecastFeatures: { leads: 80, conversion_pct: 15, ticket_promedio: 1200 },
        monetizationNote: 'Integración CRM y planes comerciales en preparación. Ver /pricing.',
      }}
    />
  );
}
