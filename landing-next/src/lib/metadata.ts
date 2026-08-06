import type { Metadata } from "next";

const BASE_URL = "https://byebut.com";

/**
 * Metadata centralizado para el landing de ByeBut.
 * Importar en app/layout.tsx como `export const metadata: Metadata = siteMetadata`
 * y en páginas hijas sobreescribir sólo los campos que difieran.
 */
export const siteMetadata: Metadata = {
  metadataBase: new URL(BASE_URL),

  // ── Básico ──────────────────────────────────────────────────────────────
  title: {
    default: "ByeBut - Bienestar digital familiar | LocalFirst, privacidad por diseño",
    template: "%s | ByeBut",
  },
  description:
    "Control parental donde TÚ controlas qué datos compartir. Privacidad por diseño. Para padres que quieren acompañar, no espiar. MVP beta disponible hoy.",
  keywords: [
    "control parental",
    "privacidad digital",
    "localfirst",
    "bienestar digital familiar",
    "familias",
    "GDPR",
    "datos menores",
    "monitoreo infantil",
    "e2e encryption",
    "parental control",
  ],
  authors: [{ name: "ByeBut Remix", url: BASE_URL }],
  creator: "ByeBut Remix",
  publisher: "ByeBut Remix",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: BASE_URL,
    languages: {
      "es-UY": BASE_URL,
      "es-AR": BASE_URL,
      "es-CO": BASE_URL,
    },
  },

  // ── Open Graph ───────────────────────────────────────────────────────────
  openGraph: {
    type: "website",
    url: BASE_URL,
    siteName: "ByeBut",
    locale: "es_UY",
    title: "ByeBut - Bienestar digital familiar sin comprometer privacidad",
    description:
      "Control parental donde TÚ controlas qué datos compartir. Privacidad por diseño. Para padres que quieren acompañar, no espiar.",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "ByeBut — Bienestar digital familiar, privacidad por diseño",
      },
    ],
  },

  // ── Twitter / X ──────────────────────────────────────────────────────────
  twitter: {
    card: "summary_large_image",
    site: "@byebut",
    creator: "@byebut",
    title: "ByeBut - Bienestar digital familiar",
    description:
      "Donde TÚ controlas qué datos compartir. Privacidad por diseño. MVP beta disponible hoy.",
    images: ["/og-image.svg"],
  },

  // ── Íconos ───────────────────────────────────────────────────────────────
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
    shortcut: "/favicon.ico",
  },

  // ── Manifest (PWA) ───────────────────────────────────────────────────────
  manifest: "/manifest.json",

  // ── Theme ────────────────────────────────────────────────────────────────
  themeColor: "#1F2937",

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
  path = "",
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
