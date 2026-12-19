import type { Metadata } from 'next';
import BenchLanding from './BenchLanding';
import { serializeJsonLd } from '@/lib/structured-data';

export const metadata: Metadata = {
  title: 'ByeBut Bench | Benchmark verificable de endpoints IA y plataformas — ByeBut',
  description:
    'API de benchmarking: medí tu endpoint OpenAI-compatible (latencia, disponibilidad, tokens/s), la calidad de respuestas con checks deterministas, o la disponibilidad de cualquier URL pública. Score 0-100 con rubric publicado y API key bb_* self-serve.',
  keywords: [
    'benchmark API IA',
    'medir latencia LLM endpoint',
    'benchmark OpenAI compatible',
    'uptime probe API',
    'scorecard verificable',
    'API benchmarking B2B',
  ],
  openGraph: {
    title: 'ByeBut Bench | Benchmark verificable — ByeBut',
    description:
      'Score 0-100 con rubric publicado para endpoints de IA, calidad de respuestas y plataformas. Metodología transparente, API self-serve.',
    url: 'https://byebut.com/bench',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/bench' },
};

export const dynamic = 'force-dynamic';

const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut Bench',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'API de benchmarking verificable: suites fijas y versionadas para endpoints de IA OpenAI-compatible, checks deterministas de calidad de respuestas y probes HTTP de disponibilidad. Score 0-100 con rubric publicado.',
  offers: {
    '@type': 'Offer',
    price: '200',
    priceCurrency: 'USD',
    description: 'Plan API mensual — quota por API key bb_*',
  },
  url: 'https://byebut.com/bench',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Qué es ByeBut Bench?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Una API de benchmarking: ejecuta suites fijas y versionadas contra tu endpoint de IA OpenAI-compatible, verifica calidad de respuestas con checks deterministas, o probea la disponibilidad de URLs públicas. Devuelve un score 0-100 con rubric publicado.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Cómo obtengo una API key?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Self-serve desde byebut.com/bench siendo owner/admin de una organización. Las keys bb_* también sirven para Tasación, Carbon API y MediaForge. La clave cruda se muestra una sola vez.',
      },
    },
    {
      '@type': 'Question',
      name: '¿El benchmark es verificable?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Sí. Los prompts y checks de cada suite son públicos en GET /api/v1/bench/suites, el rubric de score está publicado, y cada run persiste métricas por item (latencia, http_status, checks pasados/fallados) consultables por GET /runs/:id.',
      },
    },
  ],
};

export default function BenchPage() {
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
      <BenchLanding />
    </>
  );
}
