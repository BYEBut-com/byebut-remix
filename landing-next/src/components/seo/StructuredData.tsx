/**
 * StructuredData - Componente para JSON-LD (Schema.org)
 *
 * Módulo CANÓNICO de structured data del sitio. Renderiza <script>
 * inline in the HTML. The home FAQ uses the same content resolver for visible
 * text and JSON-LD; server rendering starts with the verified local fallback.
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
import { createLandingFaqSchema, getLandingFaqs } from '@/lib/landing-faq';
import { getPublicBaseUrl } from '@/lib/metadata';
import { getVerifiedSameAsUrls } from '@/lib/socialChannels';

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
const PUBLIC_BASE_URL = getPublicBaseUrl();

const ORGANIZATION_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${PUBLIC_BASE_URL}/#organization`,
  name: 'ByeBut',
  url: PUBLIC_BASE_URL,
  logo: `${PUBLIC_BASE_URL}/byebut-logo.svg`,
  description:
    'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    availableLanguage: ['Spanish', 'English'],
  },
  // sameAs: solo perfiles reales configurados vía NEXT_PUBLIC_SOCIAL_*
  // (ver src/lib/socialChannels.ts). Nunca emitir placeholders ni cuentas ajenas.
  sameAs: getVerifiedSameAsUrls(),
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
    '@id': `${PUBLIC_BASE_URL}/#website`,
    name: 'ByeBut',
    url: PUBLIC_BASE_URL,
    publisher: { '@id': `${PUBLIC_BASE_URL}/#organization` },
    inLanguage: 'es-UY',
    description:
      'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
  };

  return <StructuredData type="website" data={data} />;
}

// Product Schema — solo superficies que existen (verificado 2026-12-11).
// Sin `offers`: los precios inventados (Family $9.99, Schools $500...)
// no corresponden al pricing real de la plataforma.
export function ProductSchema() {
  const products = [
    {
      '@type': 'Product',
      name: 'ByeBut Cloud',
      description:
        'Herramientas web con dashboards, orquestación de agentes y APIs. La disponibilidad depende del módulo y la configuración.',
      category: 'Software',
    },
    {
      '@type': 'Product',
      name: 'ByeBut Agent',
      description:
        'Agente de dispositivo para Windows. Las funciones disponibles dependen del módulo y la configuración.',
      category: 'Software',
    },
    {
      '@type': 'Product',
      name: 'ByeBut CLI',
      description: 'Interfaz de línea de comandos para las herramientas documentadas de ByeBut.',
      category: 'Software',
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

export function FAQSchema({ content }: { content?: unknown }) {
  return <StructuredData type="faq" data={createLandingFaqSchema(getLandingFaqs(content))} />;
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
        item: PUBLIC_BASE_URL,
      },
    ],
  };

  return <StructuredData type="breadcrumb" data={data} />;
}
