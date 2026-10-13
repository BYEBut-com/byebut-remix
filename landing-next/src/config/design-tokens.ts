/**
 * Design System Tokens
 *
 * Valores centralizados para colores, tipografía, espaciado y animaciones.
 * Exportables a TypeScript y sincronizables con variables CSS.
 */

export const designTokens = {
  colors: {
    base: {
      bg: '#0B0F19',
      surface: '#0F1419',
      overlay: 'rgba(15, 20, 25, 0.8)',
    },
    semantic: {
      primary: { hue: 200, sat: 70, light: 55 }, // Cyan
      accent: { hue: 280, sat: 75, light: 60 }, // Violet
      success: { hue: 120, sat: 65, light: 50 }, // Emerald
      warning: { hue: 40, sat: 100, light: 50 }, // Amber
      danger: { hue: 0, sat: 80, light: 55 }, // Red
      info: { hue: 210, sat: 70, light: 55 }, // Blue
    },
    text: {
      primary: '#E5E7EB',
      secondary: '#9CA3AF',
      disabled: '#6B7280',
      inverse: '#111827',
    },
    borders: {
      light: 'rgba(255, 255, 255, 0.12)',
      medium: 'rgba(255, 255, 255, 0.2)',
    },
  },

  typography: {
    fontFamily: "'Inter Variable', system-ui, -apple-system, sans-serif",
    monoFamily: "'Fira Code', 'Courier New', monospace",
    sizes: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },
    weights: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
    lineHeights: {
      tight: 1.2,
      normal: 1.5,
      relaxed: 1.75,
    },
  },

  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
    '3xl': '4rem',
  },

  shadows: {
    none: 'none',
    sm: '0 1px 2px 0 rgba(0, 0, 0, 0.3)',
    md: '0 4px 6px -1px rgba(0, 0, 0, 0.4)',
    lg: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
    xl: '0 20px 25px -5px rgba(0, 0, 0, 0.6)',
    glass: '0 8px 32px 0 rgba(0, 0, 0, 0.3)',
  },

  animations: {
    duration: {
      fast: '150ms',
      base: '300ms',
      slow: '500ms',
    },
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },

  breakpoints: {
    xs: '320px',
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
  },
};

/**
 * Helper para generar valor HSL desde token
 */
export const hsl = (color: { hue: number; sat: number; light: number }) =>
  `hsl(${color.hue}, ${color.sat}%, ${color.light}%)`;

/**
 * Type-safe tokens para uso en componentes
 */
export type DesignTokens = typeof designTokens;
