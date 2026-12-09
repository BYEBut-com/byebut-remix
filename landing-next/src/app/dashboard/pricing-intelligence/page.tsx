'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function PricingIntelligencePage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'pricing-intelligence',
        title: 'Hub Pricing Intelligence',
        subtitle: 'Monitoreo competitivo de precios, elasticidad y reglas de ajuste.',
        itemLabel: 'Reglas & Monitoreos',
        categories: [
          { value: 'competidor', label: 'Monitoreo competidor' },
          { value: 'regla', label: 'Regla de precio' },
          { value: 'alerta', label: 'Alerta de margen' },
        ],
        forecastDomain: 'Finance',
        forecastTitle: 'Proyección de Precios',
        forecastFeatures: { precio_base: 100, margen_pct: 25, demanda_idx: 1 },
        monetizationNote:
          'Módulo Pricing Intelligence disponible en planes corporativos. Ver /pricing.',
      }}
    />
  );
}
