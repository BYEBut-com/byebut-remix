'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function ServicePage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'service',
        title: 'Hub Atención & Soporte',
        subtitle: 'Tickets de servicio, SLAs internos y seguimiento de resoluciones.',
        itemLabel: 'Tickets & Casos',
        categories: [
          { value: 'soporte', label: 'Soporte técnico' },
          { value: 'consulta', label: 'Consulta general' },
          { value: 'incidente', label: 'Incidente' },
        ],
        monetizationNote: 'Mesa de ayuda avanzada en preparación. Consultá planes en /pricing.',
      }}
    />
  );
}
