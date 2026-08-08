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
    description: 'Transforma tus hábitos digitales - Control parental inteligente para familias.',
    sameAs: [
      'https://twitter.com/byebut',
      'https://facebook.com/byebut',
      'https://linkedin.com/company/byebut',
    ],
  }),
  website: generateWebSiteSchema({
    name: 'ByeBut',
    url: baseUrl,
    description: 'La forma más inteligente de gestionar el tiempo de pantalla y construir hábitos digitales saludables para tu familia.',
  }),
  software: generateSoftwareApplicationSchema({
    name: 'ByeBut - Control Parental',
    description: 'Aplicación de control parental inteligente con IA para gestionar el tiempo de pantalla y construir hábitos digitales saludables.',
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
