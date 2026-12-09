'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function HospitalityPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'hospitality',
        title: 'Hub Hospitalidad & Turismo',
        subtitle: 'Gestión de alojamientos, ocupación, reservas y eficiencia energética hotelera.',
        itemLabel: 'Alojamientos & Reservas',
        categories: [
          { value: 'habitacion', label: 'Habitación / Suite' },
          { value: 'reserva', label: 'Reserva' },
          { value: 'servicio', label: 'Servicio adicional' },
        ],
        forecastDomain: 'Hospitality',
        forecastTitle: 'Proyección de Ocupación',
        forecastFeatures: { habitaciones: 40, ocupacion_pct: 72, temporada: 1 },
        monetizationNote:
          'Facturación específica de hospitalidad en preparación. Podés gestionar tu suscripción general desde /pricing.',
      }}
    />
  );
}
