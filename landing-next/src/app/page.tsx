/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Server component: solo exporta metadata SEO y delega el render a
 * `LandingPageClient` (client component). El flujo real de secciones
 * vive en `src/app/LandingPageClient.tsx`:
 *
 * 1. UnfoldingHeader (editorial) → navegación cálida alabastro + auth modal
 * 2. AnnouncementSlot            → avisos propios (solo si NEXT_PUBLIC_ANNOUNCEMENTS=on)
 * 3. HeroEditorialV2             → papel #F6F3EC + Fraunces + buscador real + marquee #0F0E0D
 * 4. VitrinaShowcase             → #0F0E0D estilo Envato (filtros + mosaico visual)
 * 5. ThreePathsEditorial         → #F6F3EC estilo Substack (hogar / equipos / builders)
 * 6. ProductSurfacesEditorial    → #EFEBE2 (Cloud, Agent, CLI)
 * 7. HowItWorksStrip             → #F6F3EC (3 pasos)
 * 8. CapabilitiesLedger          → #0F0E0D (5 motores reales)
 * 9. PricingEditorialV2          → #F6F3EC (SSOT @byebut/pricing)
 * 10. FaqEditorialV2             → #EFEBE2 (acordeón nativo)
 * 11. FinalCTAEditorial + FooterPremium → #0F0E0D (FooterPremium intacto)
 *
 * Structured data JSON-LD: Organization + WebSite los emite el layout raíz
 * (`src/components/seo/StructuredData.tsx`, único schema Organization del
 * sitio); la landing agrega Product/FAQ/Breadcrumb propios.
 *
 * NOTA: secciones viejas (HeroPremium, SmartQuiz, ImpactCounter,
 * EsgCalculatorSection) fueron eliminadas por código muerto — no volver
 * a referenciarlas en docs/comentarios.
 */

import type { Metadata } from 'next';
import LandingPageClient from './LandingPageClient';

// SEO Metadata completa para landing principal
export const metadata: Metadata = {
  title: 'ByeBut | Todo tu ecosistema digital, bajo tu propio ritmo',
  description:
    'Controlá dispositivos, automatizá lo repetitivo y explorá herramientas web, agente para Windows y CLI desde una sola cuenta. Para tu casa, tu equipo o para construir.',
  keywords: [
    'ecosistema digital',
    'control parental',
    'ahorro energético',
    'soberanía de datos',
    'agentes ia',
    'orquestación multi-agente',
    'byebut cloud',
    'byebut agent',
    'byebut cli',
    'Uruguay',
    'LatAm',
  ],
  authors: [{ name: 'ByeBut Team' }],
  creator: 'ByeBut',
  publisher: 'ByeBut',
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
  openGraph: {
    type: 'website',
    locale: 'es_UY',
    url: 'https://byebut.com',
    title: 'ByeBut | Todo tu ecosistema digital, bajo tu propio ritmo',
    description:
      'Herramientas web, agente para Windows y CLI desde una sola cuenta: control, automatización y transparencia por módulo.',
    siteName: 'ByeBut',
    images: [
      {
        url: 'https://byebut.com/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Controlá tu ecosistema digital y que te ahorre',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut | Todo tu ecosistema digital, bajo tu propio ritmo',
    description:
      'Herramientas web, agente para Windows y CLI desde una sola cuenta: control, automatización y transparencia por módulo.',
    images: ['https://byebut.com/og-image.jpg'],
    creator: '@byebut',
  },
  alternates: {
    canonical: 'https://byebut.com',
    languages: {
      'es-UY': 'https://byebut.com',
      'es-ES': 'https://byebut.com',
      'x-default': 'https://byebut.com',
    },
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION }
    : undefined,
};

// Server component wrapper
export default function LandingPage() {
  return <LandingPageClient />;
}
