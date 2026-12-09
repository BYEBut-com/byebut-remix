'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function GovernmentPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'government',
        title: 'Hub Gobierno & Sector Público',
        subtitle: 'Programas públicos, transparencia, infraestructura cívica y reportes ESG.',
        itemLabel: 'Programas & Expedientes',
        categories: [
          { value: 'programa', label: 'Programa público' },
          { value: 'infraestructura', label: 'Infraestructura' },
          { value: 'transparencia', label: 'Reporte de transparencia' },
        ],
        monetizationNote:
          'Licenciamiento institucional para organismos públicos en preparación. Ver /pricing.',
      }}
    />
  );
}
