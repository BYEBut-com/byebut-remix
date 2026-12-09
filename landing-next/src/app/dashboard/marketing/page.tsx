'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function MarketingPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'marketing',
        title: 'Hub Marketing & Growth',
        subtitle: 'Iniciativas de adquisición, audiencias y atribución de campañas.',
        itemLabel: 'Iniciativas',
        categories: [
          { value: 'adquisicion', label: 'Adquisición' },
          { value: 'retencion', label: 'Retención' },
          { value: 'contenido', label: 'Contenido' },
        ],
        monetizationNote:
          'Herramientas de marketing incluidas en planes Growth/Corporate. Ver /pricing.',
      }}
    />
  );
}
