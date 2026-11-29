/**
 * Design System v2 - UNIFIED DESIGN SYSTEM FOR BYEBUS
 * =====================================================
 *
 * Official, authoritative design system for the ByeBut landing.
 * Single source of truth for:
 * - Color palette (official ByeBut brand)
 * - Typography scales (headings, body, captions)
 * - Spacing grid (4px base)
 * - Animations & transitions
 * - Shadows & depth (z-index layers)
 * - Border radius
 * - Breakpoints (Tailwind responsive)
 * - CTA button styles (neuromarketing-optimized)
 * - Gradients (hero, light, accent, luxury)
 *
 * Usage:
 *   import { COLORS, TYPOGRAPHY, SPACING, ... } from '@/lib/design-system-v2'
 *
 * Last updated: 2026-09-28
 * Status: PRODUCTION READY
 */

import type { CSSProperties } from 'react';

// ============================================================
// TYPE DEFINITIONS
// ============================================================

export type ColorToken =
  | 'primary' // Bienestar: #059669 (Emerald-600)
  | 'accent' // Tecnología: #0d9488 (Teal)
  | 'cta' // Urgencia: #f97316 (Orange-500)
  | 'luxury' // ESG: #fbbf24 (Gold)
  | 'dark' // Fondos: #0f172a (Dark slate)
  | 'white' // Neutrals: #ffffff
  | 'light-gray' // Light: #f8fafc
  | 'text-primary' // Text Primary: #0f172a
  | 'text-secondary'; // Text Secondary: #64748b

export type TypographyScale = 'h1' | 'h2' | 'h3' | 'body-lg' | 'body' | 'caption' | 'small';

export type SpacingUnit =
  | 'xs' // 4px
  | 'sm' // 8px
  | 'md' // 12px
  | 'lg' // 16px
  | 'xl' // 24px
  | '2xl' // 32px
  | '3xl' // 48px
  | '4xl'; // 64px

export type MotionSpeed =
  | 'fast' // 150ms (UI feedback, hover)
  | 'standard' // 300ms (section reveals, theme change)
  | 'slow'; // 500ms (page transitions, modal)

export type Breakpoint =
  | 'xs' // 0px (mobile-first default)
  | 'sm' // 640px (tablet)
  | 'md' // 768px (desktop)
  | 'lg' // 1024px (large desktop)
  | 'xl' // 1280px (extra large)
  | '2xl'; // 1536px (ultra wide)

export type ShadowLevel = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export type BorderRadiusSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

export type ElevationLevel = 'base' | 'dropdown' | 'sticky' | 'modal' | 'toast';

export type AnimationName = 'fadeIn' | 'slideInUp' | 'slideInDown' | 'scaleIn' | 'glowPulse';

export type GradientType = 'hero' | 'light' | 'accent' | 'luxury';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'urgency';

// ============================================================
// COLORS - Official ByeBut Palette
// ============================================================

export const COLORS = {
  // Primary colors (official ByeBut)
  primary: '#059669', // Emerald-600 (Bienestar)
  accent: '#0d9488', // Teal (Tecnología)
  cta: '#f97316', // Orange-500 (Urgencia)
  luxury: '#fbbf24', // Gold (ESG)
  dark: '#0f172a', // Dark slate (Fondos)
  white: '#ffffff', // White (Neutrals)
  lightGray: '#f8fafc', // Light slate
  textPrimary: '#0f172a', // Text primary (dark slate)
  textSecondary: '#64748b', // Text secondary (slate-500)

  // Color variations (light shades for backgrounds, hover states)
  primaryLight: '#d1fae5', // Emerald-100
  primaryLighter: '#ecfdf5', // Emerald-50
  accentLight: '#ccfbf1', // Teal-100
  accentLighter: '#f0fdfa', // Teal-50
  ctaLight: '#fed7aa', // Orange-100
  ctaLighter: '#fffbeb', // Orange-50
  luxuryLight: '#fef3c7', // Gold-100
  luxuryLighter: '#fffbeb', // Gold-50

  // Neutral spectrum
  neutralLight: '#f1f5f9', // Slate-100
  neutralMedium: '#cbd5e1', // Slate-300
  neutralDark: '#334155', // Slate-700

  // Dark mode support
  darkText: '#ffffff', // White text on dark
  darkBg: '#0a0f1f', // Very dark blue
  darkBgSecondary: '#1e293b', // Dark slate

  // Additional utilities
  error: '#dc2626', // Red-600
  success: '#16a34a', // Green-600
  warning: '#ea580c', // Orange-600
  info: '#0284c7', // Blue-600
} as const;

// Color token map for type-safe access
export const COLOR_MAP: Record<ColorToken, string> = {
  primary: COLORS.primary,
  accent: COLORS.accent,
  cta: COLORS.cta,
  luxury: COLORS.luxury,
  dark: COLORS.dark,
  white: COLORS.white,
  'light-gray': COLORS.lightGray,
  'text-primary': COLORS.textPrimary,
  'text-secondary': COLORS.textSecondary,
};

// ============================================================
// TYPOGRAPHY - Complete type system
// ============================================================

export interface TypographyStyle extends CSSProperties {
  fontSize: string;
  lineHeight: number | string;
  fontWeight: number;
  letterSpacing?: string;
}

export interface ResponsiveTypography {
  mobile: TypographyStyle;
  desktop: TypographyStyle;
}

export const TYPOGRAPHY: Record<TypographyScale, ResponsiveTypography> = {
  // Heading 1: Hero/page titles
  h1: {
    mobile: {
      fontSize: '40px',
      lineHeight: 1.1,
      fontWeight: 700,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      letterSpacing: '-0.02em',
    },
    desktop: {
      fontSize: '56px',
      lineHeight: 1.1,
      fontWeight: 700,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      letterSpacing: '-0.02em',
    },
  },

  // Heading 2: Section titles
  h2: {
    mobile: {
      fontSize: '28px',
      lineHeight: 1.2,
      fontWeight: 700,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      letterSpacing: '-0.01em',
    },
    desktop: {
      fontSize: '36px',
      lineHeight: 1.2,
      fontWeight: 700,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      letterSpacing: '-0.01em',
    },
  },

  // Heading 3: Subsections
  h3: {
    mobile: {
      fontSize: '24px',
      lineHeight: 1.3,
      fontWeight: 600,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    },
    desktop: {
      fontSize: '28px',
      lineHeight: 1.3,
      fontWeight: 600,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    },
  },

  // Body Large: Feature highlights, important text
  'body-lg': {
    mobile: {
      fontSize: '16px',
      lineHeight: 1.6,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
    desktop: {
      fontSize: '18px',
      lineHeight: 1.6,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
  },

  // Body: Standard paragraph text
  body: {
    mobile: {
      fontSize: '14px',
      lineHeight: 1.5,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
    desktop: {
      fontSize: '16px',
      lineHeight: 1.5,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
  },

  // Caption: Labels, metadata, small text
  caption: {
    mobile: {
      fontSize: '12px',
      lineHeight: 1.4,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      letterSpacing: '0.5px',
    },
    desktop: {
      fontSize: '14px',
      lineHeight: 1.4,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      letterSpacing: '0.5px',
    },
  },

  // Small: Fine print, helper text
  small: {
    mobile: {
      fontSize: '12px',
      lineHeight: 1.3,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
    desktop: {
      fontSize: '12px',
      lineHeight: 1.3,
      fontWeight: 400,
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    },
  },
} as const;

// ============================================================
// SPACING - 4px base grid system
// ============================================================

export const SPACING: Record<SpacingUnit, string> = {
  xs: '4px', // 0.25rem
  sm: '8px', // 0.5rem
  md: '12px', // 0.75rem
  lg: '16px', // 1rem
  xl: '24px', // 1.5rem
  '2xl': '32px', // 2rem
  '3xl': '48px', // 3rem
  '4xl': '64px', // 4rem
} as const;

export const SECTION_PADDING = {
  mobile: {
    vertical: '64px', // py-16 (4 * 16px)
    horizontal: '16px', // px-4
  },
  desktop: {
    vertical: '96px', // py-24 (6 * 16px)
    horizontal: '32px', // px-8
  },
} as const;

export const CONTAINER = {
  maxWidth: '80rem', // max-w-7xl (1280px)
  maxWidthMedium: '56rem', // max-w-4xl (896px)
  paddingMobile: '16px', // px-4
  paddingDesktop: '32px', // px-8
} as const;

// ============================================================
// ANIMATIONS & TRANSITIONS
// ============================================================

export const MOTION: Record<MotionSpeed, { duration: number; durationMs: string }> = {
  fast: { duration: 150, durationMs: '150ms' },
  standard: { duration: 300, durationMs: '300ms' },
  slow: { duration: 500, durationMs: '500ms' },
} as const;

export const EASING = {
  inOut: 'cubic-bezier(0.4, 0, 0.2, 1)', // Standard ease-in-out
  out: 'cubic-bezier(0, 0, 0.2, 1)', // Ease-out (enter animations)
  in: 'cubic-bezier(0.4, 0, 1, 1)', // Ease-in (exit animations)
  bounce: 'cubic-bezier(0.34, 1.56, 0.64, 1)', // Bounce effect
} as const;

export const ANIMATIONS: Record<AnimationName, CSSProperties> = {
  // Fade in: opacity 0 → 1, fast
  fadeIn: {
    animation: `fadeIn ${MOTION.fast.durationMs} ${EASING.out} forwards`,
  },

  // Slide in from bottom: translateY(20px) → 0, standard
  slideInUp: {
    animation: `slideInUp ${MOTION.standard.durationMs} ${EASING.out} forwards`,
  },

  // Slide in from top: translateY(-20px) → 0, standard
  slideInDown: {
    animation: `slideInDown ${MOTION.standard.durationMs} ${EASING.out} forwards`,
  },

  // Scale in: scale(0.95) → 1, fast
  scaleIn: {
    animation: `scaleIn ${MOTION.fast.durationMs} ${EASING.out} forwards`,
  },

  // Glow pulse: subtle glow effect, 3s infinite
  glowPulse: {
    animation: `glowPulse 3s ${EASING.inOut} infinite`,
  },
} as const;

// CSS keyframes (to be injected into global styles)
export const KEYFRAMES = `
  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes slideInUp {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes slideInDown {
    from {
      opacity: 0;
      transform: translateY(-20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes scaleIn {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes glowPulse {
    0%, 100% {
      box-shadow: 0 0 20px rgba(5, 150, 105, 0.3);
    }
    50% {
      box-shadow: 0 0 30px rgba(5, 150, 105, 0.5);
    }
  }
` as const;

// ============================================================
// SHADOWS & DEPTH
// ============================================================

export const SHADOWS: Record<ShadowLevel, string> = {
  sm: '0 1px 2px rgba(0, 0, 0, 0.05)',
  md: '0 4px 6px rgba(0, 0, 0, 0.1)',
  lg: '0 10px 15px rgba(0, 0, 0, 0.1)',
  xl: '0 20px 25px rgba(0, 0, 0, 0.1)',
  '2xl': '0 25px 50px rgba(0, 0, 0, 0.1)',
} as const;

export const Z_INDEX: Record<ElevationLevel, number> = {
  base: 0, // Default stacking
  dropdown: 10, // Dropdowns, menus
  sticky: 20, // Sticky headers, navbars
  modal: 30, // Modals, dialogs
  toast: 40, // Toast notifications, alerts
} as const;

// ============================================================
// BORDER RADIUS
// ============================================================

export const BORDER_RADIUS: Record<BorderRadiusSize, string> = {
  sm: '4px', // Small elements
  md: '8px', // Standard elements
  lg: '12px', // Buttons, cards
  xl: '16px', // Large cards, hero sections
  full: '9999px', // Pills, fully rounded buttons
} as const;

// ============================================================
// BREAKPOINTS - Tailwind responsive design
// ============================================================

export const BREAKPOINTS: Record<Breakpoint, string> = {
  xs: '0px', // Mobile-first default
  sm: '640px', // Tablet
  md: '768px', // Desktop (iPad landscape)
  lg: '1024px', // Large desktop
  xl: '1280px', // Extra large
  '2xl': '1536px', // Ultra wide
} as const;

export const BREAKPOINT_VALUES: Record<Breakpoint, number> = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
} as const;

// ============================================================
// CTA BUTTON STYLES - Neuromarketing optimized
// ============================================================

export interface ButtonStyle {
  base: string;
  hover: string;
  active: string;
  disabled: string;
}

export const CTA_BUTTONS: Record<ButtonVariant, ButtonStyle> = {
  // Primary: High contrast, high urgency orange (conversion +15%)
  primary: {
    base: 'bg-orange-500 text-white font-semibold shadow-lg',
    hover: 'hover:bg-orange-600 hover:shadow-xl hover:scale-105',
    active: 'active:scale-95',
    disabled: 'disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none',
  },

  // Secondary: Lower visual weight, professional
  secondary: {
    base: 'border-2 border-emerald-600 text-emerald-600 font-semibold bg-transparent',
    hover: 'hover:bg-emerald-50 hover:border-emerald-700',
    active: 'active:scale-95',
    disabled: 'disabled:border-gray-400 disabled:text-gray-400 disabled:cursor-not-allowed',
  },

  // Ghost: Minimal, elegant, text-only
  ghost: {
    base: 'bg-transparent text-emerald-600 font-medium underline-offset-4',
    hover: 'hover:underline hover:text-emerald-700',
    active: 'active:opacity-75',
    disabled: 'disabled:text-gray-400 disabled:cursor-not-allowed',
  },

  // Urgency: Red for scarcity/urgency messaging (conversion +21%)
  urgency: {
    base: 'bg-red-500 text-white font-semibold shadow-lg',
    hover: 'hover:bg-red-600 hover:shadow-xl hover:scale-105',
    active: 'active:scale-95',
    disabled: 'disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none',
  },
} as const;

// Helper function to combine button styles
export function getButtonClasses(
  variant: ButtonVariant = 'primary',
  includeActive: boolean = true
): string {
  const style = CTA_BUTTONS[variant];
  const classes = [style.base, style.hover, style.disabled];

  if (includeActive) {
    classes.push(style.active);
  }

  return classes.join(' ');
}

// ============================================================
// GRADIENTS - Hero, light, accent, luxury variants
// ============================================================

export const GRADIENTS: Record<GradientType, { css: string; tailwind: string }> = {
  // Hero: Deep emerald to teal to dark (main brand gradient)
  hero: {
    css: 'linear-gradient(135deg, #059669 0%, #0d9488 50%, #0f172a 100%)',
    tailwind: 'from-emerald-600 via-teal-600 to-dark',
  },

  // Light: Soft pastels (backgrounds, low contrast)
  light: {
    css: 'linear-gradient(135deg, #d1fae5 0%, #ccfbf1 100%)',
    tailwind: 'from-emerald-100 to-teal-100',
  },

  // Accent: Vibrant emerald to teal (CTAs, highlights)
  accent: {
    css: 'linear-gradient(135deg, #10b981 0%, #0d9488 100%)',
    tailwind: 'from-emerald-500 to-teal-500',
  },

  // Luxury: Gold to amber (premium, ESG sections)
  luxury: {
    css: 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)',
    tailwind: 'from-gold-400 to-amber-700',
  },
} as const;

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

/**
 * Get typography style for a given scale
 * Returns object with mobile and desktop variants
 */
export function getTypography(scale: TypographyScale): ResponsiveTypography {
  return TYPOGRAPHY[scale];
}

/**
 * Get spacing value in pixels
 */
export function getSpacing(unit: SpacingUnit): string {
  return SPACING[unit];
}

/**
 * Get motion speed configuration
 */
export function getMotionSpeed(speed: MotionSpeed): { duration: number; durationMs: string } {
  return MOTION[speed];
}

/**
 * Get shadow value
 */
export function getShadow(level: ShadowLevel): string {
  return SHADOWS[level];
}

/**
 * Get z-index value for a layer
 */
export function getZIndex(level: ElevationLevel): number {
  return Z_INDEX[level];
}

/**
 * Get border radius value
 */
export function getBorderRadius(size: BorderRadiusSize): string {
  return BORDER_RADIUS[size];
}

/**
 * Get breakpoint pixel value
 */
export function getBreakpoint(breakpoint: Breakpoint): string {
  return BREAKPOINTS[breakpoint];
}

/**
 * Get gradient CSS value
 */
export function getGradient(type: GradientType): string {
  return GRADIENTS[type].css;
}

/**
 * Get gradient Tailwind classes
 */
export function getGradientTailwind(type: GradientType): string {
  return GRADIENTS[type].tailwind;
}

/**
 * Get color value by token
 */
export function getColor(token: ColorToken): string {
  return COLOR_MAP[token];
}

/**
 * Check if breakpoint is mobile
 */
export function isMobileBreakpoint(breakpoint: Breakpoint): boolean {
  return BREAKPOINT_VALUES[breakpoint] < 768;
}

/**
 * Check if breakpoint is desktop
 */
export function isDesktopBreakpoint(breakpoint: Breakpoint): boolean {
  return BREAKPOINT_VALUES[breakpoint] >= 768;
}

// ============================================================
// PRESET COMBINATIONS
// ============================================================

/**
 * Common preset combinations for frequently used patterns
 */
export const PRESETS = {
  // Card component base styles
  card: {
    base: `bg-white rounded-lg shadow-md p-4`,
    hover: `hover:shadow-lg transition-shadow duration-300`,
  },

  // Button base + size combinations
  buttonMd: `px-4 py-2 rounded-md font-medium transition-all duration-150`,
  buttonLg: `px-6 py-3 rounded-lg font-semibold transition-all duration-150`,

  // Section container
  sectionContainer: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24`,

  // Flex center
  flexCenter: `flex items-center justify-center`,

  // Grid
  gridResponsive: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6`,

  // Text truncation
  textTruncate: `truncate`,
  textClampTwoLines: `line-clamp-2`,
  textClampThreeLines: `line-clamp-3`,

  // Focus ring (accessibility)
  focusRing: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-500`,
} as const;

// ============================================================
// STRIPE/LINEAR STYLE PATTERNS & GLOW EFFECTS
// ============================================================

export const PATTERNS = {
  // Grid pattern for subtle texture
  grid: {
    css: `
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px);
      background-size: 40px 40px;
    `,
    tailwind:
      'bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[length:40px_40px]',
  },

  // Dot pattern for subtle texture
  dots: {
    css: `
      background-image: radial-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px);
      background-size: 20px 20px;
    `,
    tailwind:
      'bg-[radial-gradient(rgba(255,255,255,0.1)_1px,transparent_1px)] bg-[length:20px_20px]',
  },

  // Noise texture for organic feel
  noise: {
    css: `
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
      opacity: 0.03;
    `,
    tailwind: 'opacity-[0.03]',
  },
} as const;

// Multi-layer glow effect function
export function getGlowShadow(
  color: string,
  intensity: 'subtle' | 'medium' | 'strong' = 'medium'
): string {
  const intensityMap = {
    subtle: { spread: 10, opacity: 0.15, ambient: 0.1 },
    medium: { spread: 20, opacity: 0.3, ambient: 0.2 },
    strong: { spread: 30, opacity: 0.5, ambient: 0.3 },
  };

  const config = intensityMap[intensity];
  return `
    0 1px 3px rgba(0, 0, 0, 0.12),
    0 ${config.spread}px 40px -10px ${color}${Math.round(config.opacity * 255)
      .toString(16)
      .padStart(2, '0')},
    0 0 20px ${color}${Math.round(config.ambient * 255)
      .toString(16)
      .padStart(2, '0')}
  `;
}

// Glassmorphism utility
export const GLASSMORPHISM = {
  light: 'backdrop-blur-xl bg-white/80 border border-white/20',
  dark: 'backdrop-blur-xl bg-black/40 border border-white/10',
  accent: (color: string) => `backdrop-blur-xl bg-${color}/10 border border-${color}/20`,
} as const;

// Shine effect for buttons
export const SHINE_EFFECT = {
  base: 'relative overflow-hidden',
  shine: `
    &::after {
      content: '';
      position: absolute;
      top: -50%;
      left: -50%;
      width: 200%;
      height: 200%;
      background: linear-gradient(45deg, transparent, rgba(255,255,255,0.1), transparent);
      transform: translateX(-100%);
      transition: transform 0.6s;
    }
    &:hover::after {
      transform: translateX(100%);
    }
  `,
} as const;

// Staggered animation delay
export function getStaggerDelay(index: number, baseDelay: number = 100): string {
  return `${index * baseDelay}ms`;
}

// Ultra-premium shadows (Stripe/Linear style)
export const PREMIUM_SHADOWS = {
  subtle: '0 1px 2px rgba(0, 0, 0, 0.05), 0 0 20px rgba(0, 0, 0, 0.02)',
  base: '0 4px 6px rgba(0, 0, 0, 0.07), 0 0 20px rgba(0, 0, 0, 0.04)',
  elevated: '0 10px 15px rgba(0, 0, 0, 0.1), 0 0 30px rgba(0, 0, 0, 0.06)',
  premium: '0 20px 25px rgba(0, 0, 0, 0.12), 0 0 40px rgba(0, 0, 0, 0.08)',
  glow: (color: string) => `0 0 20px 5px ${color}20, 0 10px 30px rgba(0, 0, 0, 0.1)`,
} as const;

// ============================================================
// EXPORT SUMMARY
// ============================================================

/**
 * Design System v2 Export Summary
 *
 * Main exports:
 * - COLORS: Official ByeBut color palette
 * - TYPOGRAPHY: Complete typographic scale
 * - SPACING: 4px-based spacing system
 * - MOTION: Animation speeds and easing
 * - ANIMATIONS: Pre-defined animation styles
 * - SHADOWS: Depth system (sm → 2xl)
 * - Z_INDEX: Elevation layers (base → toast)
 * - BORDER_RADIUS: Rounded corner sizes
 * - BREAKPOINTS: Responsive breakpoints
 * - CTA_BUTTONS: Button variants (primary, secondary, ghost, urgency)
 * - GRADIENTS: Hero, light, accent, luxury gradients
 * - PRESETS: Common style combinations
 * - KEYFRAMES: CSS animation definitions
 * - PATTERNS: Grid, dots, noise textures (Stripe/Linear style)
 * - GLASSMORPHISM: Backdrop blur utilities
 * - PREMIUM_SHADOWS: Ultra-premium shadow system
 *
 * Utility functions:
 * - getTypography(), getSpacing(), getMotionSpeed()
 * - getShadow(), getZIndex(), getBorderRadius()
 * - getBreakpoint(), getGradient(), getColor()
 * - isMobileBreakpoint(), isDesktopBreakpoint()
 * - getButtonClasses()
 * - getGlowShadow(): Multi-layer glow effect
 * - getStaggerDelay(): Staggered animation delay
 */
