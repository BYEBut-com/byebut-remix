'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function DataPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'data',
        title: 'Hub Datos & Analítica',
        subtitle: 'Datasets, pipelines de ingesta, métricas de calidad y exportación.',
        itemLabel: 'Datasets',
        categories: [
          { value: 'dataset', label: 'Dataset' },
          { value: 'pipeline', label: 'Pipeline' },
          { value: 'reporte', label: 'Reporte' },
        ],
        monetizationNote: 'Planes Data Analytics & API disponibles en /pricing.',
      }}
    />
  );
}
