/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Server component: solo exporta metadata SEO y delega el render a
 * `LandingPageClient` (client component). El flujo real de secciones
 * vive en `src/app/LandingPageClient.tsx`:
 *
 * 1. UnfoldingHeader   → navegación y login (AuthModal)
 * 2. AnnouncementSlot  → avisos propios (solo si NEXT_PUBLIC_ANNOUNCEMENTS=on)
 * 3. HeroAgentOrchestrator → hero "Gestioná todo tu ecosistema digital"
 * 4. #experiencias     → 3 caminos de entrada (día a día / equipo / builders)
 * 5. ProductsSurface   → superficies de producto (Cloud, Agent, CLI)
 * 6. ToolsCatalog      → herramientas públicas (FactCheck, Tasación, etc.)
 * 7. SolutionsCatalog  → sectores (empresas, eco-timing, /community…)
 * 8. PlatformFeatures  → soberanía local-first, Rust sidecar, swarm
 * 9. HowItWorks        → 3 pasos honestos
 * 10. PricingReal      → planes personales (audienceLock=families)
 * 11. LandingFAQ       → preguntas frecuentes
 * 12. FooterPremium    → enlaces y legal
 * 13. Avatar3D         → mascota 3D flotante (drag + chat, oculta en móvil)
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
  title: 'ByeBut | Tu ecosistema digital en un solo lugar: Cloud, Agent, CLI',
  description:
    'Explorá ByeBut Cloud, Agent para Windows y CLI. Las funciones, el tratamiento de datos y la disponibilidad dependen de cada módulo y configuración.',
  keywords: [
    'ecosistema digital',
    'agentes ia',
    'orquestación multi-agente',
    'herramientas digitales',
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
    locale: 'es_ES',
    url: 'https://byebut.com',
    title: 'ByeBut | Tu ecosistema digital en un solo lugar: Cloud, Agent, CLI',
    description:
      'Explorá ByeBut Cloud, Agent para Windows y CLI. Las funciones, el tratamiento de datos y la disponibilidad dependen de cada módulo y configuración.',
    siteName: 'ByeBut',
    images: [
      {
        url: 'https://byebut.com/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Tu ecosistema digital en un solo lugar',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut | Tu ecosistema digital en un solo lugar: Cloud, Agent, CLI',
    description:
      'Explorá ByeBut Cloud, Agent para Windows y CLI. Las funciones y el tratamiento de datos dependen de cada módulo y configuración.',
    images: ['https://byebut.com/og-image.jpg'],
    creator: '@byebut',
  },
  alternates: {
    canonical: 'https://byebut.com',
    languages: {
      'es-ES': 'https://byebut.com',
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
