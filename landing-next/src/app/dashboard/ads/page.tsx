'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function AdsPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'ads',
        title: 'Hub Publicidad & DOOH',
        subtitle: 'Campañas publicitarias, pautas en pantallas y rendimiento de anuncios.',
        itemLabel: 'Campañas',
        categories: [
          { value: 'dooh', label: 'Pantallas DOOH' },
          { value: 'digital', label: 'Campaña digital' },
          { value: 'patrocinio', label: 'Patrocinio' },
        ],
        monetizationNote: 'Cotización de pauta y planes de anunciantes disponibles en /pricing.',
      }}
    />
  );
}
