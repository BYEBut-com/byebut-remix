/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Server component: solo exporta metadata SEO y delega el render a
 * `LandingPageClient` (client component). El flujo real de secciones
 * vive en `src/app/LandingPageClient.tsx`:
 *
 * 1. UnfoldingHeader   → navegación y login
 * 2. AnnouncementSlot  → avisos propios (solo si NEXT_PUBLIC_ANNOUNCEMENTS=on)
 * 3. HeroInnovation    → hero con sugerencia del predictor + fondo HeroQuantumCanvas
 * 4. SegmentSelector   → bifurcación por segmento (familias, escuelas, empresas, etc.)
 * 5. ProblemDark       → planteo del problema
 * 6. BenefitsPremium   → beneficios contextualizados por segmento
 * 7. HowItWorks        → "Cómo funciona" en 3 pasos + preview del panel
 * 8. PricingReal       → planes
 * 9. LandingFAQ        → preguntas frecuentes
 * 10. FooterPremium    → enlaces y legal
 * 10. ConciergeLayer + Avatar3D → asistente/mascota flotante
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
  title: 'ByeBut | Soberanía digital local-first: tus datos, tus reglas',
  description:
    'Plataforma de bienestar digital para familias, escuelas, empresas y organizaciones públicas. Equilibrio de pantallas, hábitos saludables, ahorro medible y reportes de impacto verificables.',
  keywords: [
    'bienestar digital',
    'control parental',
    'equilibrio de pantallas',
    'hábitos digitales saludables',
    'bienestar laboral',
    'gestión de dispositivos escolares',
    'sostenibilidad digital',
    'ahorro energético',
    'reportes de impacto',
    'privacidad familiar',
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
    title: 'ByeBut | Soberanía digital local-first: tus datos, tus reglas',
    description:
      'Plataforma de bienestar digital para familias, escuelas, empresas y organizaciones. Equilibrio de pantallas, hábitos saludables y ahorro medible.',
    siteName: 'ByeBut',
    images: [
      {
        url: 'https://byebut.com/og-landing.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Bienestar Digital Inteligente',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut | Soberanía digital local-first: tus datos, tus reglas',
    description:
      'Plataforma de bienestar digital para familias, escuelas, empresas y organizaciones. Equilibrio de pantallas, hábitos saludables y ahorro medible.',
    images: ['https://byebut.com/og-landing.jpg'],
    creator: '@byebut',
  },
  alternates: {
    canonical: 'https://byebut.com',
    languages: {
      'es-ES': 'https://byebut.com',
    },
  },
  verification: {
    google: 'google-site-verification-code',
    yandex: 'yandex-verification-code',
  },
};

// Server component wrapper
export default function LandingPage() {
  return <LandingPageClient />;
}
