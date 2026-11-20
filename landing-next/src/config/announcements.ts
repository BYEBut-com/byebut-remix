/**
 * Announcements — publicidad propia de ByeBut (modo draft interno).
 *
 * Fuente de verdad de las piezas aprobadas para mostrarse on-site.
 * REGLAS (ver docs/PLAN_SISTEMA_MARKETING_AUTONOMO):
 * - Nada se publica fuera del sitio desde acá — esto es solo on-site.
 * - Cada pieza es un draft curado internamente; `status: 'draft'` igual se
 *   muestra si el feature flag está ON (el flag ES la aprobación).
 * - Máximo 1 banner visible por página; dismiss es permanente.
 * - `audience` filtra por segmento activo de la landing (null = todos).
 * - `startsAt`/`endsAt` ISO opcionales para ventanas de campaña.
 */

export interface Announcement {
  id: string;
  /** Segmentos a los que aplica; null/undefined = todos. */
  audience?: string[] | null;
  eyebrow?: string;
  title: string;
  body: string;
  ctaLabel?: string;
  ctaHref?: string;
  /** 'banner' = barra slim arriba; 'card' = tarjeta contextual (futuro). */
  placement: 'banner' | 'card';
  startsAt?: string;
  endsAt?: string;
}

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'draft-launch-studio',
    audience: null,
    eyebrow: 'Nuevo',
    title: 'ByeBut Studio ya genera apps completas desde una frase',
    body: 'Contanos qué necesitás y el sistema propone, construye y verifica el resultado.',
    ctaLabel: 'Probar Studio',
    ctaHref: '/ide/studio',
    placement: 'banner',
  },
  {
    id: 'draft-factcheck-api',
    audience: ['enterprise', 'government', 'healthcare'],
    eyebrow: 'API',
    title: 'Fact-check soberano con evidencia verificable',
    body: 'Verificación factual con fuentes reales y ClaimReview listo para SEO. Ideal para contenido regulado.',
    ctaLabel: 'Ver documentación',
    ctaHref: '/factcheck',
    placement: 'banner',
  },
  {
    id: 'draft-referrals',
    audience: null,
    eyebrow: 'Programa',
    title: 'Referí ByeBut y desbloqueá beneficios',
    body: 'Compartí tu link y ganá cuando tu comunidad se suma.',
    ctaLabel: 'Conocer el programa',
    ctaHref: '/dashboard/referrals',
    placement: 'banner',
    startsAt: '2026-11-19T00:00:00Z',
  },
];
