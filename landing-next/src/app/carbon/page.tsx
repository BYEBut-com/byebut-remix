import type { Metadata } from 'next';
import CarbonLanding from './CarbonLanding';
import { serializeJsonLd } from '@/lib/structured-data';

export const metadata: Metadata = {
  title: 'Carbon API | Inventario de emisiones Scope 1/2/3 por API — ByeBut',
  description:
    'API B2B de huella de carbono: reporte Scope 1/2/3 por organización con factores de emisión trazables, ESRS E1 listo para CSRD, atestaciones criptográficas con anclaje blockchain y API keys con quota. Para ERP, consultoras y reguladores.',
  keywords: [
    'carbon API',
    'huella de carbono API',
    'Scope 1 2 3 reporting',
    'ESRS E1 CSRD',
    'inventario de emisiones',
    'MRV carbono',
    'API sustainability reporting',
  ],
  openGraph: {
    title: 'Carbon API | Emisiones Scope 1/2/3 por API — ByeBut',
    description:
      'Reporte de carbono por organización vía API key. ESRS E1, atestación criptográfica y provenance de factores de emisión.',
    url: 'https://byebut.com/carbon',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/carbon' },
};

export const dynamic = 'force-dynamic';

const SOFTWARE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut Carbon API',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web API',
  description:
    'API B2B de inventario de emisiones Scope 1/2/3 por organización. Reportes ESRS E1, atestación criptográfica con anclaje blockchain y API keys con quota.',
  offers: {
    '@type': 'Offer',
    price: '200',
    priceCurrency: 'USD',
    description: 'Suscripción mensual — 10.000 calls incluidas',
  },
  url: 'https://byebut.com/carbon',
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Qué scopes cubre la Carbon API?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Scope 1 (combustibles propios), Scope 2 (energía comprada con dual reporting location/market) y Scope 3 (vuelos, commuting, compras, nube, residuos).',
      },
    },
    {
      '@type': 'Question',
      name: '¿La atestación es una certificación acreditada?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. Es self-attestation criptográfica con anclaje blockchain (accredited:false). La verificación por tercero ISO 14065 es roadmap.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Cómo se factura la Carbon API?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'USD 200/mes con 10.000 calls incluidas y USD 0.01 por call adicional. El uso se mide por API key.',
      },
    },
  ],
};

export default function CarbonPage() {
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
      <CarbonLanding />
    </>
  );
}
