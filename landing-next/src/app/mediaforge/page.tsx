import type { Metadata } from 'next';
import MediaForgeLanding from './MediaForgeLanding';
import { serializeJsonLd } from '@/lib/structured-data';

export const metadata: Metadata = {
  title: 'MediaForge API | Generación de imágenes y video por API — ByeBut',
  description:
    'API B2B de generación de media: imágenes y video corto síncrono vía API key con motor BSRE (Sovereign Render). Respuesta inline base64, cuota mensual y huella de carbono declarada. Para backends que necesitan assets sin salir de su stack.',
  keywords: [
    'generación de imágenes API',
    'generación de video API',
    'media generation API',
    'BSRE render API',
    'image generation B2B',
    'video generation API',
  ],
  openGraph: {
    title: 'MediaForge API | Imágenes y video por API — ByeBut',
    description:
      'Generación de imágenes y video corto síncrono vía API key. Motor BSRE, respuesta inline base64, cuota mensual.',
    url: 'https://byebut.com/mediaforge',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/mediaforge' },
};

export const dynamic = 'force-dynamic';

const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut MediaForge API',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'API B2B de generación de imágenes y video corto síncrono con motor BSRE (Sovereign Render). Respuesta inline base64, cuota mensual y huella de carbono declarada.',
  offers: {
    '@type': 'Offer',
    price: '200',
    priceCurrency: 'USD',
    description: 'Suscripción mensual — calls incluidas según plan',
  },
  url: 'https://byebut.com/mediaforge',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Qué formatos soporta MediaForge?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Imágenes PNG/JPG y video MP4 hasta 15 segundos. La respuesta devuelve los bytes inline en base64 (data URI) — no hay URLs persistentes ni storage gestionado por ByeBut.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Es síncrono o asíncrono?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Síncrono: POST /generate devuelve la media en la misma respuesta (~7s para imágenes, hasta 15s para video). No hay jobs async ni webhooks todavía.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Cómo se factura?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Por API key con quota mensual configurable. Cada request autenticado consume 1 unidad de quota; POST /generate consume además 1 crédito por imagen o 1 por segundo de video. El plan de referencia es USD 200/mes con 10.000 calls incluidas.',
      },
    },
  ],
};

export default function MediaForgePage() {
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
      <MediaForgeLanding />
    </>
  );
}
