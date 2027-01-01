import type { Metadata } from 'next';

const BASE_URL =
  process.env.BYEBUT_PUBLIC_URL ||
  (process.env.BYEBUT_DOMAIN ? `https://${process.env.BYEBUT_DOMAIN}` : 'https://byebut.com');

export function getPublicBaseUrl(): string {
  return BASE_URL.replace(/\/+$/, '');
}

/**
 * Metadata centralizado para el landing de ByeBut.
 * Importar en app/layout.tsx como `export const metadata: Metadata = siteMetadata`
 * y en páginas hijas sobreescribir sólo los campos que difieran.
 */
export const siteMetadata: Metadata = {
  metadataBase: new URL(BASE_URL),

  // ── Básico ──────────────────────────────────────────────────────────────
  title: {
    default: 'ByeBut | Herramientas web, agente y CLI',
    template: '%s | ByeBut',
  },
  description:
    'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
  keywords: [
    'herramientas digitales',
    'agente de dispositivo',
    'interfaz de línea de comandos',
    'APIs',
    'factcheck',
    'tasación',
    'energía y dispositivos',
    'uruguay',
    'latam',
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
    title: 'ByeBut | Herramientas web, agente y CLI',
    description:
      'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut: herramientas web, agente de dispositivo y CLI',
      },
    ],
  },

  // ── Twitter / X ──────────────────────────────────────────────────────────
  twitter: {
    card: 'summary_large_image',
    site: '@byebut',
    creator: '@byebut',
    title: 'ByeBut | Herramientas web, agente y CLI',
    description:
      'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
    images: ['/og-image.jpg'],
  },

  // ── Íconos ───────────────────────────────────────────────────────────────
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
    shortcut: '/favicon.ico',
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
