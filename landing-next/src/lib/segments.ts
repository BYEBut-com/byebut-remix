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

export type Segment = (typeof ALL_SEGMENTS)[number];

export const SEGMENT_METADATA: Record<
  Segment,
  {
    label: string;
    description: string;
    color: string;
    gradient: string;
    icon: string;
  }
> = {
  families: {
    label: 'Familias',
    description: 'Bienestar digital y hábitos saludables en el hogar.',
    color: '#10B981',
    gradient: 'from-emerald-500 to-teal-600',
    icon: 'users',
  },
  enterprise: {
    label: 'Empresas',
    description: 'Bienestar digital y organización para equipos.',
    color: '#3B82F6',
    gradient: 'from-blue-500 to-indigo-600',
    icon: 'building',
  },
  schools: {
    label: 'Escuelas',
    description: 'Gestión responsable de dispositivos en educación.',
    color: '#6366F1',
    gradient: 'from-indigo-500 to-purple-600',
    icon: 'graduation-cap',
  },
  government: {
    label: 'Gobierno',
    description: 'Opciones para instituciones públicas.',
    color: '#1E40AF',
    gradient: 'from-blue-700 to-blue-900',
    icon: 'landmark',
  },
  healthcare: {
    label: 'Salud',
    description: 'Opciones de bienestar digital en salud.',
    color: '#14B8A6',
    gradient: 'from-teal-500 to-cyan-600',
    icon: 'heart-pulse',
  },
  casino: {
    label: 'Juego responsable',
    description: 'Opciones para prácticas de juego responsable.',
    color: '#F97316',
    gradient: 'from-orange-500 to-red-600',
    icon: 'shield-alert',
  },
  retail: {
    label: 'Comercio',
    description: 'Opciones para equipos de comercio.',
    color: '#EF4444',
    gradient: 'from-red-500 to-rose-600',
    icon: 'shopping-bag',
  },
  office: {
    label: 'Oficinas',
    description: 'Opciones para espacios de trabajo.',
    color: '#64748B',
    gradient: 'from-slate-500 to-slate-700',
    icon: 'briefcase',
  },
  'video-studio': {
    label: 'Estudio de video',
    description: 'Herramientas disponibles para contenido multimedia.',
    color: '#8B5CF6',
    gradient: 'from-violet-500 to-purple-600',
    icon: 'video',
  },
  'tech-startups': {
    label: 'Startups tecnológicas',
    description: 'Opciones para equipos tecnológicos en crecimiento.',
    color: '#EC4899',
    gradient: 'from-pink-500 to-rose-600',
    icon: 'zap',
  },
  web3: {
    label: 'Web3',
    description: 'Alcance disponible para proyectos Web3.',
    color: '#F59E0B',
    gradient: 'from-amber-500 to-orange-600',
    icon: 'cpu',
  },
  esg: {
    label: 'Sostenibilidad y ESG',
    description: 'Herramientas disponibles para sostenibilidad y ESG.',
    color: '#22C55E',
    gradient: 'from-green-500 to-emerald-600',
    icon: 'leaf',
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
  return SEGMENT_METADATA[segment]?.icon || 'circle';
};
