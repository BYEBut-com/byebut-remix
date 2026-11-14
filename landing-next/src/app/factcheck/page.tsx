import type { Metadata } from 'next';
import FactCheckLanding from './FactCheckLanding';

export const metadata: Metadata = {
  title: 'FACtCHEC | Verificación factual soberana por API — fuentes oficiales, no Google',
  description:
    'API de verificación factual multi-país con fuentes oficiales nacionales frescas (INE, BCRA, BCB, FRED, Eurostat, World Bank). Veredictos supported/contradicted con evidencia y ClaimReview schema.org para SEO. Para medios, legaltech, fintech y GovTech.',
  keywords: [
    'verificación factual API',
    'fact check automático',
    'ClaimReview schema.org',
    'fuentes oficiales estadísticas',
    'verificación de datos Uruguay Argentina Brasil',
    'factcheck soberano',
    'gate de publicación contenido IA',
  ],
  openGraph: {
    title: 'FACtCHEC | Verificación factual soberana por API',
    description:
      'Verificá cualquier dato en 3 segundos contra fuentes oficiales nacionales frescas. ~110 países, evidencia trazable y ClaimReview para SEO.',
    url: 'https://byebut.com/factcheck',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-factcheck.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut FACtCHEC — API de verificación factual',
      },
    ],
  },
  alternates: { canonical: 'https://byebut.com/factcheck' },
};

export const dynamic = 'force-dynamic';

/**
 * JSON-LD: SoftwareApplication para que Google entienda el producto
 * y FAQPage para rich snippets en resultados de búsqueda.
 */
const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut FACtCHEC',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'API de verificación factual soberana multi-país. Veredictos con evidencia de fuentes oficiales nacionales frescas y salida ClaimReview schema.org.',
  offers: {
    '@type': 'AggregateOffer',
    lowPrice: '0',
    highPrice: '299',
    priceCurrency: 'USD',
    offerCount: '4',
  },
  url: 'https://byebut.com/factcheck',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿De dónde salen las fuentes de FACtCHEC?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'De fuentes oficiales nacionales frescas por país: INE Uruguay, BCRA Argentina, BCB Brasil, FRED y BLS de EE.UU., Eurostat para la UE y World Bank como capa global. No depende de Google.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Qué veredictos devuelve la API?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'supported, partially_supported, contradicted o insufficient_evidence. La política es conservadora: sin evidencia suficiente se abstiene en lugar de afirmar.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Qué es el bloque ClaimReview?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Un JSON-LD schema.org listo para embeber en el HTML de tu sitio. Permite que Google y otros motores muestren tus verificaciones como fact checks visibles en los resultados de búsqueda.',
      },
    },
  ],
};

export default function FactCheckPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SOFTWARE_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />
      <FactCheckLanding />
    </>
  );
}
