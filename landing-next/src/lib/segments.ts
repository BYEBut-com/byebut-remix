/**
 * Segment Configuration - Single Source of Truth (Landing)
 *
 * COHESIÓN: Este archivo es la única fuente de verdad para los segmentos en landing
 * Todo cambio de segmentos debe hacerse AQUÍ PRIMERO
 *
 * Principios:
 * - COHESIÓN: Schema, types, docs, y código deben referenciar esta lista
 * - DISREGACIÓN: Cada vertical puede operar independientemente
 * - INTUICIÓN: Aprendizaje continuo de patrones por segmento
 */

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

export type Segment = typeof ALL_SEGMENTS[number];

export const SEGMENT_METADATA: Record<Segment, {
  label: string;
  description: string;
  color: string;
  gradient: string;
  icon: string;
}> = {
  families: {
    label: 'Families',
    description: 'Control parental y bienestar digital familiar',
    color: '#10B981',
    gradient: 'from-emerald-500 to-teal-600',
    icon: '👨‍👩‍👧‍👦',
  },
  enterprise: {
    label: 'Enterprise',
    description: 'Productividad corporativa y BYOD',
    color: '#3B82F6',
    gradient: 'from-blue-500 to-indigo-600',
    icon: '🏢',
  },
  schools: {
    label: 'Schools',
    description: 'Gestión de dispositivos en educación',
    color: '#6366F1',
    gradient: 'from-indigo-500 to-purple-600',
    icon: '🎓',
  },
  government: {
    label: 'Government',
    description: 'Cumplimiento y seguridad gubernamental',
    color: '#1E40AF',
    gradient: 'from-blue-700 to-blue-900',
    icon: '🏛️',
  },
  healthcare: {
    label: 'Healthcare',
    description: 'Bienestar digital en salud',
    color: '#14B8A6',
    gradient: 'from-teal-500 to-cyan-600',
    icon: '🏥',
  },
  casino: {
    label: 'Casino',
    description: 'Juego responsable y monitoreo',
    color: '#F97316',
    gradient: 'from-orange-500 to-red-600',
    icon: '🎰',
  },
  retail: {
    label: 'Retail',
    description: 'Productividad en comercio',
    color: '#EF4444',
    gradient: 'from-red-500 to-rose-600',
    icon: '🛒',
  },
  office: {
    label: 'Office',
    description: 'Productividad de oficina',
    color: '#64748B',
    gradient: 'from-slate-500 to-slate-700',
    icon: '💼',
  },
  'video-studio': {
    label: 'Video Studio',
    description: 'Generación de contenido multimedia',
    color: '#8B5CF6',
    gradient: 'from-violet-500 to-purple-600',
    icon: '🎬',
  },
  'tech-startups': {
    label: 'Tech Startups',
    description: 'Startups tecnológicas en crecimiento',
    color: '#EC4899',
    gradient: 'from-pink-500 to-rose-600',
    icon: '🚀',
  },
  web3: {
    label: 'Web3',
    description: 'Economía de tokens y blockchain',
    color: '#F59E0B',
    gradient: 'from-amber-500 to-orange-600',
    icon: '⛓️',
  },
  esg: {
    label: 'ESG',
    description: 'Impacto ambiental y certificación',
    color: '#22C55E',
    gradient: 'from-green-500 to-emerald-600',
    icon: '🌱',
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

export const getSegmentGradient = (segment: Segment): string => {
  return SEGMENT_METADATA[segment]?.gradient || 'from-blue-500 to-indigo-600';
};

export const getSegmentIcon = (segment: Segment): string => {
  return SEGMENT_METADATA[segment]?.icon || '🎯';
};
