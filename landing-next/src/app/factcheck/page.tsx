import type { Metadata } from 'next';
import FactCheckLanding from './FactCheckLanding';
import { serializeJsonLd } from '@/lib/structured-data';
import { buildPageMetadata, getPublicBaseUrl } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'FactCheck | Verificación factual',
  description:
    'Herramienta web y API para analizar afirmaciones con la evidencia disponible. Revisá fuentes, límites y planes antes de integrar; los resultados no sustituyen una revisión editorial.',
  path: '/factcheck',
});

export const dynamic = 'force-dynamic';

/**
 * JSON-LD: SoftwareApplication para que Google entienda el producto
 * y FAQPage para rich snippets en resultados de búsqueda.
 */
const FACTCHECK_URL = `${getPublicBaseUrl()}/factcheck`;

const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut FACtCHEC',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'Herramienta web y API para analizar afirmaciones con evidencia disponible; los resultados no sustituyen una revisión editorial.',
  url: FACTCHECK_URL,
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
        text: 'Las fuentes y la cobertura dependen de la consulta. Revisá la evidencia y las referencias disponibles en cada resultado y en la documentación de la API.',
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
        text: 'Un formato estructurado para describir verificaciones. La publicación y visualización dependen de los datos incluidos y de las políticas de cada buscador.',
      },
    },
  ],
};

export default function FactCheckPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(SOFTWARE_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(FAQ_JSON_LD) }}
      />
      <FactCheckLanding />
    </>
  );
}
