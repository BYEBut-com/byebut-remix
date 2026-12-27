/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Server component: solo exporta metadata SEO y delega el render a
 * `LandingPageClient` (client component). El flujo real de secciones
 * vive en `src/app/LandingPageClient.tsx`:
 *
 * 1. UnfoldingHeader   → navegación y login (AuthModal)
 * 2. AnnouncementSlot  → avisos propios (solo si NEXT_PUBLIC_ANNOUNCEMENTS=on)
 * 3. HeroAgentOrchestrator → hero "Controlá tu ecosistema digital y que te ahorre"
 * 4. #experiencias     → 3 caminos de entrada (día a día / equipo / builders)
 * 5. ProductsSurface   → superficies de producto (Cloud, Agent, CLI)
 * 6. PlatformFeatures  → los 5 motores Rust traducidos a beneficios de billetera
 * 7. ToolsCatalog      → herramientas públicas (FactCheck, Tasación, etc.)
 * 8. SolutionsCatalog  → sectores con landing real (empresas, eco-timing, etc.)
 * 9. HowItWorks        → 3 pasos honestos
 * 10. PricingReal      → planes personales (audienceLock=families) + tabla comparativa
 * 11. LandingFAQ       → preguntas frecuentes
 * 12. FooterPremium    → enlaces y legal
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
  title: 'ByeBut | Controlá tu ecosistema digital y que te ahorre',
  description:
    'ByeBut Cloud, Agent para Windows y CLI: soberanía de datos, automatización que reduce consumo y planes con ROI visible. Para tu casa, tu equipo o para construir.',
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
    title: 'ByeBut | Controlá tu ecosistema digital y que te ahorre',
    description:
      'ByeBut Cloud, Agent para Windows y CLI: soberanía de datos, automatización que reduce consumo y planes con ROI visible.',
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
    title: 'ByeBut | Controlá tu ecosistema digital y que te ahorre',
    description:
      'ByeBut Cloud, Agent para Windows y CLI: soberanía de datos, automatización que reduce consumo y planes con ROI visible.',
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
