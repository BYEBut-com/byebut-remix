'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function HealthcarePage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'healthcare',
        title: 'Hub Salud & Clínicas',
        subtitle: 'Centros asistenciales, equipamiento médico y gestión operativa.',
        itemLabel: 'Unidades & Equipamiento',
        categories: [
          { value: 'unidad', label: 'Unidad clínica' },
          { value: 'equipo', label: 'Equipamiento médico' },
          { value: 'protocolo', label: 'Protocolo' },
        ],
        forecastDomain: 'Healthcare',
        forecastTitle: 'Proyección de Demanda Clínica',
        forecastFeatures: { consultas_dia: 60, camas_ocupadas: 18, personal: 12 },
        monetizationNote: 'Planes para instituciones de salud en preparación. Ver /pricing.',
      }}
    />
  );
}
