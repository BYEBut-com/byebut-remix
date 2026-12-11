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
    'Ecosistema digital con orquestación de agentes IA: soberanía de datos, local-first y plataformas Cloud, Agent y CLI.',
  foundingDate: '2024',
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    availableLanguage: ['Spanish', 'English'],
  },
  // sameAs: solo perfiles reales — Twitter/X apuntaba a cuenta ajena;
  // LinkedIn/Discord/YouTube aún no existen (re-agregar al crearlos).
  sameAs: ['https://github.com/byebut'],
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

// Product Schema — solo superficies que existen (verificado 2026-12-11).
// Sin `offers`: los precios inventados (Family $9.99, Schools $500...)
// no corresponden al pricing real de la plataforma.
export function ProductSchema() {
  const products = [
    {
      '@type': 'Product',
      name: 'ByeBut Cloud',
      description:
        'Plataforma web: dashboards, orquestador de agentes y APIs de predicción y fact-checking',
      category: 'Software',
    },
    {
      '@type': 'Product',
      name: 'ByeBut Agent',
      description:
        'Agente de dispositivo para Windows: tiempo de pantalla, reglas de uso y enforcement',
      category: 'Software',
    },
    {
      '@type': 'Product',
      name: 'ByeBut CLI',
      description: 'CLI para operar el orquestador de agentes y el predictor desde la terminal',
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

// FAQ Schema — debe reflejar el FAQ visible de la home (LandingFAQ.tsx).
// Schema desalineado del contenido visible = rich result ignorado/penalizado.
export function FAQSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿ByeBut es gratis?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Hay un plan de entrada sin costo para probar la experiencia base. Los planes pagos agregan funciones avanzadas. Los precios vigentes están en la sección de planes de la home.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Mis datos quedan en servidores de ByeBut?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No para lo esencial. ByeBut está pensado para correr en tu propio dispositivo: las reglas, los hábitos y la información básica no se suben a servidores centralizados.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Sirve para más que familias?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí. La misma lógica de ecosistema digital aplica a equipos, organizaciones y otros contextos. Cada uno tiene su propia landing con casos de uso específicos.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cómo funciona el programa de referidos?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Al crear tu cuenta recibís un link único. Cada persona que se registre con tu link queda asociada a tu cuenta y los beneficios se acreditan en tu panel de referidos.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Puedo cancelar cuando quiera?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí. No hay permanencia forzada ni contratos anuales obligatorios en los planes estándar.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Qué pasa con los dispositivos de chicos o empleados?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'ByeBut trabaja con acuerdos explícitos: cada persona ve las reglas, puede proponer cambios y el progreso es visible para todos los involucrados. No es una herramienta de vigilancia oculta.',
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
