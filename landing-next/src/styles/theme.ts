/**
 * Tema visual compartido para landings de ByeBut (Editorial Viva).
 * Fuente única de colores y tokens para mantener coherencia entre
 * la landing principal y las landings por vertical.
 */

export const EDITORIAL_THEME = {
  colors: {
    paper: '#F6F3EC',
    paperAlt: '#EFEBE2',
    obsidian: '#0F0E0D',
    obsidianSoft: '#1A1816',
    ink: '#171513',
    inkMuted: '#5C5750',
    border: '#DDD7CC',
    borderDark: '#2E2A26',
    accent: '#C84B31',
    accentHover: '#A83B24',
    accentSoft: '#F3DFD9',
    textOnDark: '#F6F3EC',
    textOnDarkMuted: '#B7B0A4',
  },
  verticalAccents: {
    carbon: { primary: '#1F6F54', soft: '#DFEFE8', dark: '#0D261D' },
    esg: { primary: '#256D85', soft: '#DFEDF2', dark: '#0F252E' },
    health: { primary: '#2D6A9F', soft: '#E1ECF5', dark: '#102233' },
    education: { primary: '#9A5B13', soft: '#F5EADB', dark: '#2E1C07' },
  },
  cta: {
    primaryLabel: 'Empezar gratis',
    secondaryLabel: 'Ver otras verticales',
  },
} as const;

export type VerticalAccentKey = keyof typeof EDITORIAL_THEME.verticalAccents;
