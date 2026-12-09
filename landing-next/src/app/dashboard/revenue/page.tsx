'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function RevenuePage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'revenue',
        title: 'Hub Revenue Operations',
        subtitle: 'Flujos de ingresos, objetivos comerciales y proyecciones financieras.',
        itemLabel: 'Flujos de Ingresos',
        categories: [
          { value: 'recurrente', label: 'Ingreso recurrente (MRR)' },
          { value: 'transaccional', label: 'Transaccional' },
          { value: 'expansion', label: 'Expansión / Upsell' },
        ],
        forecastDomain: 'Finance',
        forecastTitle: 'Proyección de Ingresos (Finance)',
        forecastFeatures: { mrr_usd: 5000, churn_pct: 3, crecimiento_pct: 8 },
        monetizationNote: 'Módulo de Revenue Ops incluido en planes corporativos. Ver /pricing.',
      }}
    />
  );
}
