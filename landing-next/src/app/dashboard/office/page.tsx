'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function OfficePage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'office',
        title: 'Hub Oficina & Espacios',
        subtitle:
          'Gestión de puestos de trabajo, salas, ocupación y consumo energético de oficinas.',
        itemLabel: 'Espacios & Activos',
        categories: [
          { value: 'sala', label: 'Sala de reuniones' },
          { value: 'puesto', label: 'Puesto de trabajo' },
          { value: 'equipamiento', label: 'Equipamiento' },
        ],
        monetizationNote: 'Gestión de oficinas incluida en planes corporativos. Ver /pricing.',
      }}
    />
  );
}
