/**
 * Design System Constants
 * Estandarización de gradientes, spacing y colores para toda la landing
 * P1 Goal: Cohesión visual + conversión +70%
 * Updated: 2026-09-19 based on 2026 CRO research and color psychology data
 */

// ============================================================
// GRADIENTS - Segment-specific for brand differentiation
// ============================================================

export const GRADIENTS = {
  // Families: Verde esmeralda (cálido, familiar, seguro) - Identidad principal
  families: {
    hero: 'from-emerald-900 via-teal-900 to-slate-900',
    light: 'from-emerald-950/60 to-teal-950/60',
    accent: 'from-emerald-500 to-teal-600',
  },

  // Schools: Índigo educativo (profesional, inspirador)
  schools: {
    hero: 'from-indigo-950 via-blue-900 to-slate-900',
    light: 'from-indigo-950/60 to-blue-950/60',
    accent: 'from-indigo-500 to-blue-600',
  },

  // Enterprise: Azul corporativo (confiable, productivo)
  enterprise: {
    hero: 'from-blue-900 via-slate-900 to-gray-900',
    light: 'from-blue-950/60 to-slate-950/60',
    accent: 'from-blue-600 to-slate-700',
  },

  // Government: Azul institucional (oficial, público)
  government: {
    hero: 'from-blue-950 via-slate-900 to-gray-900',
    light: 'from-blue-950/60 to-slate-950/60',
    accent: 'from-blue-800 to-slate-800',
  },

  // Healthcare: Teal salud (calmado, médico)
  healthcare: {
    hero: 'from-teal-900 via-cyan-900 to-slate-900',
    light: 'from-teal-950/60 to-cyan-950/60',
    accent: 'from-teal-600 to-cyan-700',
  },

  // Casino: Cian energía (eco-dimming)
  casino: {
    hero: 'from-cyan-950 via-sky-900 to-slate-900',
    light: 'from-cyan-950/60 to-sky-950/60',
    accent: 'from-cyan-600 to-sky-700',
  },

  // Retail: Celeste comercio (urgencia contenida)
  retail: {
    hero: 'from-sky-950 via-blue-900 to-slate-900',
    light: 'from-sky-950/60 to-blue-950/60',
    accent: 'from-sky-600 to-blue-700',
  },

  // Office: Slate productividad (oficina, eficiente)
  office: {
    hero: 'from-slate-900 via-gray-900 to-zinc-900',
    light: 'from-slate-900/60 to-gray-900/60',
    accent: 'from-slate-700 to-gray-800',
  },

  // Video Studio: Índigo creatividad (multimedia, producción)
  'video-studio': {
    hero: 'from-indigo-950 via-blue-900 to-slate-900',
    light: 'from-indigo-950/60 to-blue-950/60',
    accent: 'from-indigo-500 to-blue-600',
  },

  // Tech Startups: Teal crecimiento (startup, escalable)
  'tech-startups': {
    hero: 'from-emerald-950 via-teal-900 to-slate-900',
    light: 'from-emerald-950/60 to-teal-950/60',
    accent: 'from-emerald-500 to-teal-600',
  },

  // Web3: Esmeralda profundo blockchain (crypto, tokens)
  web3: {
    hero: 'from-teal-950 via-emerald-900 to-slate-900',
    light: 'from-teal-950/60 to-emerald-950/60',
    accent: 'from-teal-600 to-emerald-700',
  },

  // ESG: Verde sustentabilidad (ambiente, impacto)
  esg: {
    hero: 'from-green-900 via-emerald-900 to-slate-900',
    light: 'from-green-950/60 to-emerald-950/60',
    accent: 'from-green-600 to-emerald-700',
  },
} as const;

// ============================================================
// SPACING - Reutilizable en todas partes
// ============================================================

export const SPACING = {
  // Secciones normales
  section: 'py-20 sm:py-24 md:py-28',
  sectionCompact: 'py-16 sm:py-20 md:py-24',

  // Hero sections (más grande, más impactante)
  hero: 'py-24 sm:py-32 md:py-40',
  heroCompact: 'py-20 sm:py-28',

  // Container padding
  container: 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8',
  containerSm: 'max-w-4xl mx-auto px-4 sm:px-6 lg:px-8',
  containerLg: 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8',
} as const;

// ============================================================
// COLORS - Segment-specific based on 2026 CRO research
// ============================================================

export const COLORS = {
  families: {
    primary: '#059669', // emerald-600 (health, nature, family)
    primaryLight: '#d1fae5', // emerald-100
    text: '#047857', // emerald-700
    button: '#10b981', // emerald-500
  },
  schools: {
    primary: '#2563EB', // blue-600 (professional, educational)
    primaryLight: '#dbeafe', // blue-100
    text: '#1d4ed8', // blue-700
    button: '#3b82f6', // blue-500
  },
  enterprise: {
    primary: '#2563EB', // blue-600 (trust, stability, intelligence)
    primaryLight: '#dbeafe', // blue-100
    text: '#1d4ed8', // blue-700
    button: '#3b82f6', // blue-500
  },
  government: {
    primary: '#1E3A8A', // blue-900 (official, institutional)
    primaryLight: '#dbeafe', // blue-100
    text: '#1e40af', // blue-800
    button: '#3b82f6', // blue-500
  },
  healthcare: {
    primary: '#0D9488', // teal-600 (medical, calm, health)
    primaryLight: '#ccfbf1', // teal-100
    text: '#0f766e', // teal-700
    button: '#14b8a6', // teal-500
  },
  casino: {
    primary: '#EA580C', // orange-600 (energy, excitement)
    primaryLight: '#ffedd5', // orange-100
    text: '#c2410c', // orange-700
    button: '#f97316', // orange-500
  },
  retail: {
    primary: '#DC2626', // red-600 (commerce, urgency)
    primaryLight: '#fee2e2', // red-100
    text: '#b91c1c', // red-700
    button: '#ef4444', // red-500
  },
  office: {
    primary: '#334155', // slate-700 (professional, office)
    primaryLight: '#f1f5f9', // slate-100
    text: '#1e293b', // slate-800
    button: '#475569', // slate-600
  },
  'video-studio': {
    primary: '#7C3AED', // violet-600 (creative, multimedia)
    primaryLight: '#ede9fe', // violet-100
    text: '#6d28d9', // violet-700
    button: '#8b5cf6', // violet-500
  },
  'tech-startups': {
    primary: '#DB2777', // pink-600 (innovation, startup)
    primaryLight: '#fce7f3', // pink-100
    text: '#be185d', // pink-700
    button: '#ec4899', // pink-500
  },
  web3: {
    primary: '#D97706', // amber-600 (crypto, blockchain)
    primaryLight: '#fef3c7', // amber-100
    text: '#b45309', // amber-700
    button: '#f59e0b', // amber-500
  },
  esg: {
    primary: '#16A34A', // green-600 (sustainability, environment)
    primaryLight: '#dcfce7', // green-100
    text: '#15803d', // green-700
    button: '#22c55e', // green-500
  },
  // Colores globales para consistencia
  luxury: '#C9A227', // Gold accent
  dark: '#0D1117', // Dark background
  white: '#FFFFFF', // White
  gray: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },
} as const;

// ============================================================
// SECTION BACKGROUND PATTERNS
// ============================================================

export const SECTION_BG = {
  hero: 'bg-gradient-to-br',
  light: 'bg-gray-50',
  white: 'bg-white',
  accent: (
    segment:
      | 'families'
      | 'schools'
      | 'enterprise'
      | 'government'
      | 'healthcare'
      | 'casino'
      | 'retail'
      | 'office'
      | 'video-studio'
      | 'tech-startups'
      | 'web3'
      | 'esg'
  ) => {
    return `bg-gradient-to-r ${GRADIENTS[segment].light}`;
  },
} as const;

// ============================================================
// CTA BUTTON STYLES - High-conversion based on 2026 data
// ============================================================

export const CTA_STYLES = {
  // Primary CTAs - Use high-contrast orange for +15% conversion
  primary: 'bg-orange-500 text-white hover:bg-orange-600 font-semibold',
  primaryDark: 'bg-orange-600 text-white hover:bg-orange-700 font-semibold',

  // Secondary CTAs - Lower visual weight
  secondary: 'border-2 border-slate-300 text-slate-700 hover:bg-slate-50',
  secondaryWhite: 'border-2 border-white text-white hover:bg-white/10',

  // Urgency CTAs - Use red for +21% conversion
  urgency: 'bg-red-500 text-white hover:bg-red-600 font-semibold',

  // Brand-colored CTAs - For brand consistency when needed
  coloredFamilies: 'bg-emerald-600 text-white hover:bg-emerald-700',
  coloredSchools: 'bg-blue-600 text-white hover:bg-blue-700',
  coloredEnterprise: 'bg-blue-600 text-white hover:bg-blue-700',
  coloredGovernment: 'bg-blue-900 text-white hover:bg-blue-950',
  coloredHealthcare: 'bg-teal-600 text-white hover:bg-teal-700',
  coloredCasino: 'bg-cyan-600 text-white hover:bg-cyan-700',
  coloredRetail: 'bg-sky-600 text-white hover:bg-sky-700',
  coloredOffice: 'bg-slate-700 text-white hover:bg-slate-800',
  coloredVideoStudio: 'bg-indigo-600 text-white hover:bg-indigo-700',
  coloredTechStartups: 'bg-teal-600 text-white hover:bg-teal-700',
  coloredWeb3: 'bg-emerald-700 text-white hover:bg-emerald-800',
  coloredEsg: 'bg-green-600 text-white hover:bg-green-700',
} as const;

// ============================================================
// UTILITY FUNCTION
// ============================================================

/**
 * Get gradient by segment
 */
export function getGradient(
  segment:
    | 'families'
    | 'schools'
    | 'enterprise'
    | 'government'
    | 'healthcare'
    | 'casino'
    | 'retail'
    | 'office'
    | 'video-studio'
    | 'tech-startups'
    | 'web3'
    | 'esg',
  type: 'hero' | 'light' | 'accent' = 'hero'
) {
  return GRADIENTS[segment][type];
}

/**
 * Get colors by segment
 */
export function getColors(
  segment:
    | 'families'
    | 'schools'
    | 'enterprise'
    | 'government'
    | 'healthcare'
    | 'casino'
    | 'retail'
    | 'office'
    | 'video-studio'
    | 'tech-startups'
    | 'web3'
    | 'esg'
) {
  return COLORS[segment];
}

/**
 * Get CTA button class by segment
 */
export function getCtaButtonClass(
  segment:
    | 'families'
    | 'schools'
    | 'enterprise'
    | 'government'
    | 'healthcare'
    | 'casino'
    | 'retail'
    | 'office'
    | 'video-studio'
    | 'tech-startups'
    | 'web3'
    | 'esg',
  variant: 'primary' | 'secondary' | 'colored' | 'urgency' = 'primary'
) {
  if (variant === 'primary') return CTA_STYLES.primary;
  if (variant === 'secondary') return CTA_STYLES.secondary;
  if (variant === 'urgency') return CTA_STYLES.urgency;

  const coloredKey =
    `colored${segment.charAt(0).toUpperCase() + segment.slice(1)}` as keyof typeof CTA_STYLES;
  return CTA_STYLES[coloredKey] || CTA_STYLES.primary;
}

/**
 * Get segment color for any usage (buttons, backgrounds, text, etc.)
 * Provides consistent color access across all components
 */
export function getSegmentColor(
  segment:
    | 'families'
    | 'schools'
    | 'enterprise'
    | 'government'
    | 'healthcare'
    | 'casino'
    | 'retail'
    | 'office'
    | 'video-studio'
    | 'tech-startups'
    | 'web3'
    | 'esg',
  variant: 'primary' | 'primaryLight' | 'text' | 'button' = 'primary'
) {
  const segmentColors = COLORS[segment];
  return segmentColors[variant] || segmentColors.primary;
}

// ============================================================
// TRANSITION & ANIMATION
// ============================================================

export const TRANSITIONS = {
  fast: 'transition-all duration-150 ease-out',
  normal: 'transition-all duration-300 ease-out',
  smooth: 'transition-all duration-500 ease-out',
  elastic: 'transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1)',
  bounce: 'transition-all duration-300 cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

// ============================================================
// FOCUS & ACCESSIBILITY
// ============================================================

export const A11Y = {
  focusRing: 'focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500',
} as const;
