/**
 * Design System Constants
 * Estandarización de gradientes, spacing y colores para toda la landing
 * P1 Goal: Cohesión visual + conversión +70%
 */

// ============================================================
// GRADIENTS - Segmentados por producto
// ============================================================

export const GRADIENTS = {
  // Families: Verde esmeralda (cálido, familiar, seguro)
  families: {
    hero: 'from-emerald-900 via-teal-900 to-slate-900',
    light: 'from-emerald-50 to-teal-50',
    accent: 'from-emerald-500 to-teal-600',
  },
  
  // Schools: Púrpura (profesional, educativo, inspirador)
  schools: {
    hero: 'from-purple-900 via-violet-900 to-slate-900',
    light: 'from-purple-50 to-violet-50',
    accent: 'from-purple-600 to-violet-700',
  },
  
  // Enterprise: Azul (corporativo, confiable, productivo)
  enterprise: {
    hero: 'from-blue-900 via-indigo-900 to-slate-900',
    light: 'from-blue-50 to-indigo-50',
    accent: 'from-blue-600 to-indigo-700',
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
// COLORS - Coherentes con gradientes
// ============================================================

export const COLORS = {
  families: {
    primary: '#059669', // emerald-600
    primaryLight: '#d1fae5', // emerald-100
    text: '#047857', // emerald-700
    button: '#10b981', // emerald-500
  },
  schools: {
    primary: '#7c3aed', // purple-600
    primaryLight: '#ede9fe', // purple-100
    text: '#6d28d9', // purple-700
    button: '#a855f7', // purple-500
  },
  enterprise: {
    primary: '#2563eb', // blue-600
    primaryLight: '#dbeafe', // blue-100
    text: '#1e40af', // blue-700
    button: '#3b82f6', // blue-500
  },
} as const;

// ============================================================
// SECTION BACKGROUND PATTERNS
// ============================================================

export const SECTION_BG = {
  hero: 'bg-gradient-to-br',
  light: 'bg-gray-50',
  white: 'bg-white',
  accent: (segment: 'families' | 'schools' | 'enterprise') => {
    return `bg-gradient-to-r ${GRADIENTS[segment].light}`;
  },
} as const;

// ============================================================
// CTA BUTTON STYLES
// ============================================================

export const CTA_STYLES = {
  primary: 'bg-white text-slate-900 hover:bg-gray-100',
  secondary: 'border-2 border-white text-white hover:bg-white/10',
  coloredFamilies: 'bg-emerald-600 text-white hover:bg-emerald-700',
  coloredSchools: 'bg-purple-600 text-white hover:bg-purple-700',
  coloredEnterprise: 'bg-blue-600 text-white hover:bg-blue-700',
} as const;

// ============================================================
// UTILITY FUNCTION
// ============================================================

/**
 * Get gradient by segment
 */
export function getGradient(segment: 'families' | 'schools' | 'enterprise', type: 'hero' | 'light' | 'accent' = 'hero') {
  return GRADIENTS[segment][type];
}

/**
 * Get colors by segment
 */
export function getColors(segment: 'families' | 'schools' | 'enterprise') {
  return COLORS[segment];
}

/**
 * Get CTA button class by segment
 */
export function getCtaButtonClass(segment: 'families' | 'schools' | 'enterprise', variant: 'primary' | 'secondary' | 'colored' = 'primary') {
  if (variant === 'primary') return CTA_STYLES.primary;
  if (variant === 'secondary') return CTA_STYLES.secondary;
  
  const coloredKey = `colored${segment.charAt(0).toUpperCase() + segment.slice(1)}` as keyof typeof CTA_STYLES;
  return CTA_STYLES[coloredKey] || CTA_STYLES.primary;
}

// ============================================================
// TRANSITION & ANIMATION
// ============================================================

export const TRANSITIONS = {
  fast: 'transition-all duration-150',
  normal: 'transition-all duration-300',
  smooth: 'transition-all duration-500',
} as const;

// ============================================================
// FOCUS & ACCESSIBILITY
// ============================================================

export const A11Y = {
  focusRing: 'focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500',
} as const;
