'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function NonprofitPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'nonprofit',
        title: 'Hub ONG & Impacto Social',
        subtitle: 'Programas sociales, donaciones, voluntariado y métricas de impacto.',
        itemLabel: 'Programas & Campañas',
        categories: [
          { value: 'programa', label: 'Programa social' },
          { value: 'donacion', label: 'Campaña de donación' },
          { value: 'voluntariado', label: 'Voluntariado' },
        ],
        monetizationNote:
          'Programa de tarifas preferenciales para ONG en preparación. Más info en /pricing.',
      }}
    />
  );
}
