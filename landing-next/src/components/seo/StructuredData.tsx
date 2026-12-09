/**
 * StructuredData - Componente para JSON-LD (Schema.org)
 *
 * Módulo CANÓNICO de structured data del sitio. Renderiza <script>
 * inline (SSR) — NO inyecta en document.head desde useEffect, para que
 * el JSON-LD llegue en el HTML inicial y los crawlers lo lean sin JS.
 *
 * Datos de Organization unificados acá (antes había una copia divergente
 * en `src/components/StructuredData.tsx`, ya eliminada): logo real
 * `byebut-logo.svg` (existe en /public; `logo.png` no existía).
 *
 * Presets:
 * - OrganizationSchema  → schema.org/Organization (una sola fuente)
 * - WebsiteSchema       → schema.org/WebSite (sin SearchAction: no hay /search)
 * - ProductSchema       → ItemList de productos por segmento
 * - FAQSchema           → FAQPage de la landing
 * - BreadcrumbSchema    → BreadcrumbList
 */

import { serializeJsonLd } from '@/lib/structured-data';

interface StructuredDataProps {
  type: 'organization' | 'product' | 'faq' | 'breadcrumb' | 'website';
  data: any;
}

export function StructuredData({ data }: StructuredDataProps) {
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

// Fuente única de verdad para el schema Organization del sitio.
// Layout lo emite globalmente (todas las páginas); las páginas no deben
// volver a emitirlo para no duplicar JSON-LD.
const ORGANIZATION_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'ByeBut',
  url: 'https://byebut.com',
  logo: 'https://byebut.com/byebut-logo.svg',
  description:
    'Plataforma de bienestar digital con IA para familias, empresas, escuelas y organizaciones.',
  foundingDate: '2024',
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    availableLanguage: ['Spanish', 'English'],
  },
  sameAs: [
    'https://twitter.com/byebut',
    'https://linkedin.com/company/byebut',
    'https://github.com/byebut',
  ],
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Montevideo',
    addressCountry: 'UY',
  },
};

// Organization Schema — usar SOLO desde el layout raíz.
export function OrganizationSchema() {
  return <StructuredData type="organization" data={ORGANIZATION_SCHEMA} />;
}

// WebSite Schema — usar SOLO desde el layout raíz.
// Sin potentialAction/SearchAction: no existe ruta /search en la app.
export function WebsiteSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'ByeBut',
    url: 'https://byebut.com',
    description:
      'Plataforma de bienestar digital con IA para familias, empresas, escuelas y organizaciones.',
  };

  return <StructuredData type="website" data={data} />;
}

// Product Schema (multiple products for each segment)
export function ProductSchema() {
  const products = [
    {
      '@type': 'Product',
      name: 'ByeBut Family',
      description: 'Bienestar digital familiar con límites inteligentes y recompensas',
      category: 'Bienestar Digital',
      offers: {
        '@type': 'Offer',
        price: '9.99',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
    {
      '@type': 'Product',
      name: 'ByeBut Enterprise',
      description: 'Bienestar corporativo con ESG reporting y compliance',
      category: 'Bienestar Digital Empresarial',
      offers: {
        '@type': 'Offer',
        price: '2500',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
    {
      '@type': 'Product',
      name: 'ByeBut Schools',
      description: 'Bienestar digital escolar con gestión de dispositivos',
      category: 'Bienestar Digital Educativo',
      offers: {
        '@type': 'Offer',
        price: '500',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
  ];

  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: product,
    })),
  };

  return <StructuredData type="product" data={data} />;
}

// FAQ Schema
export function FAQSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Qué es ByeBut?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'ByeBut es una plataforma de bienestar digital con IA que ayuda a familias, empresas y organizaciones a gestionar el uso de tecnología de manera saludable y productiva.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cómo funciona el Innovation Hub?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'El Innovation Hub de ByeBut tiene 6 motores de innovación (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN) que trabajan en conjunto para detectar patrones, prevenir problemas y optimizar automáticamente tu ecosistema digital.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Qué incluye el plan familiar?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'El plan familiar incluye límites inteligentes, filtros de contenido, reportes de bienestar, recompensas por tiempo offline y soporte para hasta 4 niños.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Ofrecen ESG reporting?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí, ByeBut Enterprise incluye reportes ESG automáticos certificados, medición de CO₂ por dispositivo y compliance con frameworks internacionales.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Tienen versión on-premise?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí, ofrecemos arquitectura híbrida flexible con opciones cloud-first y on-premise según tus necesidades de seguridad y compliance.',
        },
      },
    ],
  };

  return <StructuredData type="faq" data={data} />;
}

// BreadcrumbList Schema
export function BreadcrumbSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Inicio',
        item: 'https://byebut.com',
      },
    ],
  };

  return <StructuredData type="breadcrumb" data={data} />;
}
