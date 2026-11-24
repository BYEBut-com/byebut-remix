import type { Metadata } from 'next';
import CarbonApiDocs from './CarbonApiDocs';

export const metadata: Metadata = {
  title: 'Carbon API — Documentación | Reportes de emisiones Scope 1/2/3 por API',
  description:
    'API pública de carbono de ByeBut: reporte de emisiones Scope 1/2/3 con factores trazables, dual reporting location/market con RECs, métricas de organización y gestión de API keys. Para ERPs, consultoras, reguladores y compliance CSRD/ESRS.',
  keywords: [
    'API de carbono',
    'reporte emisiones Scope 1 2 3',
    'carbon accounting API',
    'ESRS E1 API',
    'CSRD reporting API',
    'dual reporting location market',
    'RECs EACs API',
    'inventario de emisiones por organización',
  ],
  openGraph: {
    title: 'Carbon API | ByeBut — Emisiones Scope 1/2/3 por API',
    description:
      'Integrá el reporte de carbono de tu organización en tu ERP, consultora o regulador. Scope 1/2/3 con factores trazables y dual reporting location/market.',
    url: 'https://byebut.com/developers',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/developers' },
};

export const dynamic = 'force-dynamic';

/**
 * JSON-LD: TechArticle para que Google entienda la doc,
 * FAQPage para rich snippets en resultados de búsqueda.
 */
const TECH_ARTICLE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'TechArticle',
  headline: 'Carbon API — Documentación',
  description:
    'API pública de ByeBut para reportes de emisiones de carbono Scope 1/2/3 a nivel organización, con factores trazables, dual reporting location/market y export ESRS E1.',
  author: { '@type': 'Organization', name: 'ByeBut', url: 'https://byebut.com' },
  publisher: { '@type': 'Organization', name: 'ByeBut', url: 'https://byebut.com' },
  url: 'https://byebut.com/developers',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Cómo obtengo una API key para la Carbon API?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Desde el dashboard de la organización (panel de emisiones → API keys) o con POST /api/v1/carbon/org/:id/api-keys siendo owner o admin. La clave cruda se muestra una sola vez y tiene formato bb_*.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Qué es el dual reporting location-based / market-based?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'El reporte Scope 2 expone dos números: location_based_tCO2e usa el factor de red regional vigente, y market_based_tCO2e descuenta la cobertura de certificados EAC/REC vigentes. No se mezclan: son metodologías distintas del GHG Protocol.',
      },
    },
    {
      '@type': 'Question',
      name: '¿La Carbon API exporta ESRS E1 para CSRD?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Sí. El endpoint GET /api/v1/carbon/org/:id/esrs/e1 devuelve un export estructurado bajo el framework ESRS E1 Climate Change. Requiere autenticación de usuario (JWT) con acceso a la organización; la API key pública cubre el reporte agregado.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Qué pasa si supero la cuota de la API?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'La API aplica rate limiting por organización. Al superar el límite por minuto responde 429 TOO_MANY_REQUESTS; las cuotas mensuales configurables responden 429 QUOTA_EXCEEDED con Retry-After.',
      },
    },
  ],
};

export default function DevelopersPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(TECH_ARTICLE_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />
      <CarbonApiDocs />
    </>
  );
}
