/**
 * Segment Configuration - Single Source of Truth
 *
 * COHESIÓN: Este archivo es la única fuente de verdad para los segmentos
 * Todo cambio de segmentos debe hacerse AQUÍ PRIMERO
 *
 * Principios:
 * - COHESIÓN: Schema, types, docs, y código deben referenciar esta lista
 * - DISREGACIÓN: Cada vertical puede operar independientemente
 * - INTUICIÓN: Aprendizaje continuo de patrones por segmento
 */

import type { PricingModel } from '@byebut/pricing';

export const ALL_SEGMENTS = [
  'families',
  'enterprise',
  'schools',
  'government',
  'healthcare',
  'casino',
  'retail',
  'office',
  'video-studio',
  'tech-startups',
  'web3',
  'esg',
] as const;

export type Segment = (typeof ALL_SEGMENTS)[number];

export const SEGMENT_METADATA: Record<
  Segment,
  {
    label: string;
    description: string;
    color: string;
    vertical?: string;
    pricingModel: PricingModel;
    monetizationStrategy: string;
    pricingConfigRef: string;
  }
> = {
  families: {
    label: 'Families',
    description: 'Control parental y bienestar digital familiar',
    color: '#10B981',
    vertical: 'family',
    pricingModel: 'freemium',
    monetizationStrategy:
      'Freemium + Tiered Subscription (Free, Starter $19, Premium $35, Enterprise $75)',
    pricingConfigRef: 'FAMILY_PRICING',
  },
  enterprise: {
    label: 'Enterprise',
    description: 'Productividad corporativa y BYOD',
    color: '#3B82F6',
    vertical: 'enterprise',
    pricingModel: 'hybrid',
    monetizationStrategy:
      'Hybrid: Subscription ($300 base + $8/seat) + Performance Share ($0.01/kWh)',
    pricingConfigRef: 'HYBRID_PRICING.enterprise',
  },
  schools: {
    label: 'Schools',
    description: 'Gestión de dispositivos en educación',
    color: '#6366F1',
    vertical: 'education',
    pricingModel: 'hybrid',
    monetizationStrategy:
      'Hybrid: Subscription ($200 base + $3/student) + Energy Share (10% of savings)',
    pricingConfigRef: 'HYBRID_PRICING.schools',
  },
  government: {
    label: 'Government',
    description: 'Cumplimiento y seguridad gubernamental',
    color: '#1E40AF',
    vertical: 'government',
    pricingModel: 'performance',
    monetizationStrategy: 'Performance-based: $5,000 setup + $500 base + $50/ton CO2 avoided',
    pricingConfigRef: 'PERFORMANCE_PRICING.government',
  },
  healthcare: {
    label: 'Healthcare',
    description: 'Bienestar digital en salud',
    color: '#14B8A6',
    vertical: 'healthcare',
    pricingModel: 'hybrid',
    monetizationStrategy:
      'Hybrid: Subscription ($400 base + $15/bed) + Energy Share (10% of savings)',
    pricingConfigRef: 'HYBRID_PRICING.healthcare',
  },
  casino: {
    label: 'Casino',
    description: 'Juego responsable y monitoreo',
    color: '#F97316',
    vertical: 'gaming',
    pricingModel: 'performance',
    monetizationStrategy: 'Performance-based: $5,000 setup + $300 base + $0.03/kWh saved',
    pricingConfigRef: 'PERFORMANCE_PRICING.casino',
  },
  retail: {
    label: 'Retail',
    description: 'Productividad en comercio',
    color: '#EF4444',
    vertical: 'retail',
    pricingModel: 'performance',
    monetizationStrategy: 'Performance-based: $2,000 setup + $100 base + $0.015/kWh saved',
    pricingConfigRef: 'PERFORMANCE_PRICING.retail',
  },
  office: {
    label: 'Office',
    description: 'Productividad de oficina',
    color: '#64748B',
    vertical: 'office',
    pricingModel: 'freemium',
    monetizationStrategy: 'Freemium: Free tier + Premium subscription (pricing TBD)',
    pricingConfigRef: 'FAMILY_PRICING',
  },
  'video-studio': {
    label: 'Video Studio',
    description: 'Generación de contenido multimedia',
    color: '#8B5CF6',
    vertical: 'media',
    pricingModel: 'consulting',
    monetizationStrategy: 'Professional Services: Implementation ($5,000) + Optimization ($3,000)',
    pricingConfigRef: 'CONSULTING_PRICING',
  },
  'tech-startups': {
    label: 'Tech Startups',
    description: 'Startups tecnológicas en crecimiento',
    color: '#EC4899',
    vertical: 'startup',
    pricingModel: 'data_analytics',
    monetizationStrategy: 'Data Analytics: Analytics Dashboard ($50) + API Access ($200)',
    pricingConfigRef: 'DATA_PRICING',
  },
  web3: {
    label: 'Web3',
    description: 'Economía de tokens y blockchain',
    color: '#F59E0B',
    vertical: 'web3',
    pricingModel: 'data_analytics',
    monetizationStrategy: 'Data Analytics: API Access ($200) + Custom Insights ($500)',
    pricingConfigRef: 'DATA_PRICING',
  },
  esg: {
    label: 'ESG',
    description: 'Impacto ambiental y certificación',
    color: '#22C55E',
    vertical: 'sustainability',
    pricingModel: 'revenue_share',
    monetizationStrategy: 'Revenue Share: Certification fee ($1,000) + 25% of annual savings',
    pricingConfigRef: 'ESG_PRICING.premium',
  },
};

export const isValidSegment = (value: string): value is Segment => {
  return ALL_SEGMENTS.includes(value as Segment);
};

export const getSegmentLabel = (segment: Segment): string => {
  return SEGMENT_METADATA[segment]?.label || segment;
};

export const getSegmentColor = (segment: Segment): string => {
  return SEGMENT_METADATA[segment]?.color || '#3B82F6';
};
