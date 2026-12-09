'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function LegalPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'legal',
        title: 'Hub Legal & Cumplimiento',
        subtitle: 'Expedientes, contratos, auditorías normativas y seguimiento de vencimientos.',
        itemLabel: 'Expedientes & Contratos',
        categories: [
          { value: 'contrato', label: 'Contrato' },
          { value: 'expediente', label: 'Expediente' },
          { value: 'cumplimiento', label: 'Cumplimiento / Auditoría' },
        ],
        forecastDomain: 'Legal',
        forecastTitle: 'Proyección de Casos',
        forecastFeatures: { casos_activos: 25, complejidad: 2, plazos_dias: 30 },
        monetizationNote:
          'Planes dedicados para estudios jurídicos en preparación. Consultá los planes vigentes en /pricing.',
      }}
    />
  );
}
