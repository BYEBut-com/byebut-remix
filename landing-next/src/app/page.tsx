/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Flujo simplificado de secciones:
 *
 * 1. Header          → navegación y login
 * 2. HeroPremium     → "¿Qué es ByeBut?" — hook inmediato, CTA único, neutral
 * 3. SegmentSelector → "¿Cuál es tu mejor opción?" — bifurcación: Familia | Empresa | Escuela
 * 4. BenefitsPremium → "¿Por qué ByeBut?" — beneficios contextualizados por segmento
 * 5. SmartQuiz       → "Cuestionario" — personalización breve
 * 6. ImpactCounter   → "¿Funciona?" — métricas reales de impacto
 * 7. EsgCalculatorSection (optional) → "Impacto Ambiental" — toggle para ver módulo opcional
 * 8. PricingReal     → "¿Cuánto cuesta?" — planes simples
 * 9. FooterPremium  → enlaces y legal
 *
 * Principios de diseño:
 * - Segment selector neutral al inicio (no hardcodeado a familias)
 * - Énfasis en bienestar digital como term umbrella
 * - ESG opcional y reposicionado (módulo add-on, no core)
 * - Métricas reales de impacto medible, no simulaciones
 * - Cada sección tiene un propósito claro para el usuario
 * - Navegación intuitiva a soluciones personalizadas
 */

import type { Metadata } from 'next';
import LandingPageClient from './LandingPageClient';

// SEO Metadata completa para landing principal
export const metadata: Metadata = {
  title: 'ByeBut | Bienestar Digital Inteligente con IA - Innovation Hub',
  description:
    'Plataforma de bienestar digital con 6 motores de innovación (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN). Soluciones para familias, empresas, escuelas, gobierno, healthcare y más. ESG reporting automático, ROI calculator y bienestar digital predictivo.',
  keywords: [
    'bienestar digital',
    'control parental',
    'productividad empresarial',
    'ESG reporting',
    'innovation hub',
    'IA predictiva',
    'bienestar digital familiar',
    'control de pantallas',
    'productividad',
    'compliance',
    'sostenibilidad digital',
    'gaming de bienestar',
    'tokens $BYE',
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
    title: 'ByeBut | Bienestar Digital Inteligente con IA',
    description:
      'Plataforma de bienestar digital con 6 motores de innovación. Soluciones para familias, empresas, escuelas y más.',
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
    title: 'ByeBut | Bienestar Digital Inteligente con IA',
    description:
      'Plataforma de bienestar digital con 6 motores de innovación. Soluciones para familias, empresas, escuelas y más.',
    images: ['https://byebut.com/og-landing.jpg'],
    creator: '@byebut',
  },
  alternates: {
    canonical: 'https://byebut.com',
    languages: {
      'es-ES': 'https://byebut.com',
      'en-US': 'https://byebut.com/en',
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
