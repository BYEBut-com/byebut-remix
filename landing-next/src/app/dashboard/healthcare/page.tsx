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
        forecastDomain: 'Health',
        forecastTitle: 'Proyección de Demanda Clínica',
        forecastFeatures: { consultas_dia: 60, camas_ocupadas: 18, personal: 12 },
        specificsVertical: 'healthcare',
        monetizationNote:
          'Herramienta operativa en beta: no es un dispositivo médico, no brinda diagnósticos ni almacena datos clínicos sensibles de pacientes. Planes para instituciones de salud en preparación. Ver /pricing.',
      }}
    />
  );
}
