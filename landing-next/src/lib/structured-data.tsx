/**
 * Structured Data (Schema.org) Generator
 *
 * Generates JSON-LD structured data for better SEO.
 */

interface OrganizationSchema {
  name: string;
  url: string;
  logo: string;
  description: string;
  sameAs?: string[];
}

interface WebSiteSchema {
  name: string;
  url: string;
  description: string;
}

interface SoftwareApplicationSchema {
  name: string;
  description: string;
  applicationCategory: string;
  operatingSystem: string;
  offers?: {
    price: string;
    priceCurrency: string;
  };
}

export function generateOrganizationSchema(config: OrganizationSchema) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: config.name,
    url: config.url,
    logo: config.logo,
    description: config.description,
    sameAs: config.sameAs,
  };
}

export function generateWebSiteSchema(config: WebSiteSchema) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: config.name,
    url: config.url,
    description: config.description,
  };
}

export function generateSoftwareApplicationSchema(config: SoftwareApplicationSchema) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: config.name,
    description: config.description,
    applicationCategory: config.applicationCategory,
    operatingSystem: config.operatingSystem,
    offers: config.offers,
  };
}

// Default schemas for ByeBut
const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://byebut.com';

export const defaultSchemas = {
  organization: generateOrganizationSchema({
    name: 'ByeBut',
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    description:
      'Plataforma de bienestar digital y control de uso para familias, empresas y escuelas. Medición de impacto ambiental como módulo opcional.',
    sameAs: [
      'https://twitter.com/byebut',
      'https://facebook.com/byebut',
      'https://linkedin.com/company/byebut',
    ],
  }),
  website: generateWebSiteSchema({
    name: 'ByeBut',
    url: baseUrl,
    description:
      'Plataforma integral de bienestar digital para familias, empresas y escuelas. Gestiona dispositivos, límites de uso y medición opcional de impacto ambiental.',
  }),
  software: generateSoftwareApplicationSchema({
    name: 'ByeBut - Control de Uso y Bienestar Digital',
    description:
      'Aplicación de control de uso y bienestar digital para familias, empresas y escuelas. Gestión de dispositivos y hábitos digitales saludables.',
    applicationCategory: 'ParentalControlApplication',
    operatingSystem: 'Android, iOS, Windows, macOS',
    offers: {
      price: '9.99',
      priceCurrency: 'USD',
    },
  }),
};

// Component to render structured data
export function StructuredData({ schema }: { schema: Record<string, unknown> }) {
  if (typeof window === 'undefined') {
    return (
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
    );
  }
  return null;
}
