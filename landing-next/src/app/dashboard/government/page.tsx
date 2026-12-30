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
        specificsVertical: 'government',
        monetizationNote:
          'Herramienta operativa en preparación: no sustituye procesos oficiales de licitación ni compras públicas. Licenciamiento institucional para organismos públicos pendiente de figura legal. Ver /pricing.',
      }}
    />
  );
}
