import type { Metadata } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://byebut.com';

/**
 * Metadata centralizado para el landing de ByeBut.
 * Importar en app/layout.tsx como `export const metadata: Metadata = siteMetadata`
 * y en páginas hijas sobreescribir sólo los campos que difieran.
 */
export const siteMetadata: Metadata = {
  metadataBase: new URL(BASE_URL),

  // ── Básico ──────────────────────────────────────────────────────────────
  title: {
    default: 'ByeBut - Transformación de hábitos digitales + sustentabilidad',
    template: '%s | ByeBut',
  },
  description:
    'Plataforma de transformación de hábitos digitales y sustentabilidad ambiental. Gamificación + enforcement técnico para familias, escuelas y empresas. Reduce tu tiempo de pantalla y tu impacto ambiental.',
  keywords: [
    'transformación de hábitos digitales',
    'sustentabilidad digital',
    'bienestar digital',
    'control parental inteligente',
    'tiempo de pantalla',
    'gamificación',
    'huella digital',
    'impacto ambiental',
    'familias',
    'escuelas',
    'empresas',
    'local-first',
    'privacidad digital',
    'ia on-device',
    'seguridad infantil',
    'encriptación E2E',
    'blog control parental',
    'bienestar digital familiar',
    'inteligencia artificial parental',
  ],
  authors: [{ name: 'ByeBut Remix', url: BASE_URL }],
  creator: 'ByeBut Remix',
  publisher: 'ByeBut Remix',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: BASE_URL,
    languages: {
      'es-UY': BASE_URL,
      'es-AR': BASE_URL,
      'es-CO': BASE_URL,
    },
  },

  // ── Open Graph ───────────────────────────────────────────────────────────
  openGraph: {
    type: 'website',
    url: BASE_URL,
    siteName: 'ByeBut',
    locale: 'es_UY',
    title: 'ByeBut - Transformación de hábitos digitales + sustentabilidad ambiental',
    description:
      'Plataforma de transformación de hábitos digitales y sustentabilidad ambiental. Gamificación + enforcement técnico para reducir tiempo de pantalla e impacto ambiental.',
    images: [
      {
        url: '/og-image.svg',
        width: 1200,
        height: 630,
        alt: 'ByeBut — Transformación de hábitos digitales y sustentabilidad ambiental',
      },
    ],
  },

  // ── Twitter / X ──────────────────────────────────────────────────────────
  twitter: {
    card: 'summary_large_image',
    site: '@byebut',
    creator: '@byebut',
    title: 'ByeBut - Transformación de hábitos digitales + sustentabilidad',
    description:
      'Reduce tu tiempo de pantalla y tu impacto ambiental con gamificación y enforcement técnico.',
    images: ['/og-image.svg'],
  },

  // ── Íconos ───────────────────────────────────────────────────────────────
  icons: {
    icon: '/byebut-icon-official.png',
    apple: '/byebut-icon-official.png',
    shortcut: '/byebut-icon-official.png',
  },

  // ── Manifest (PWA) ───────────────────────────────────────────────────────
  manifest: '/manifest.webmanifest',

  // ── Verificación (agregar cuando esté disponible) ────────────────────────
  // verification: {
  //   google: "GOOGLE_SEARCH_CONSOLE_TOKEN",
  // },
};

/**
 * Helper para generar metadata de subpáginas sobreescribiendo sólo lo necesario.
 *
 * @example
 * // app/privacy/page.tsx
 * export const metadata = buildPageMetadata({
 *   title: "Política de Privacidad",
 *   description: "Cómo ByeBut protege tus datos...",
 *   path: "/privacy",
 * });
 */
export function buildPageMetadata({
  title,
  description,
  path = '',
}: {
  title: string;
  description?: string;
  path?: string;
}): Metadata {
  const url = `${BASE_URL}${path}`;

  return {
    ...siteMetadata,
    title,
    description: description ?? siteMetadata.description,
    alternates: { canonical: url },
    openGraph: {
      ...(siteMetadata.openGraph as object),
      title,
      description: description ?? (siteMetadata.openGraph?.description as string),
      url,
    },
    twitter: {
      ...(siteMetadata.twitter as object),
      title,
      description: description ?? (siteMetadata.twitter?.description as string),
    },
  };
}
