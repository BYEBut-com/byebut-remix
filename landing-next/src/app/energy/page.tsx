import type { Metadata } from 'next';
import EnergyLanding, { ENERGY_FAQS } from './EnergyLanding';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';
import { serializeJsonLd } from '@/lib/structured-data';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'ByeBut Energy | Estimaciones y límites por dispositivo',
  description:
    'Herramientas energéticas y escenarios estimados. La compatibilidad, medición, reportes y condiciones dependen de la integración concreta.',
  path: '/energy',
});

export const dynamic = 'force-dynamic';

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: ENERGY_FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
};

export default function EnergyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(FAQ_JSON_LD) }}
      />
      <VerticalLegalNotice vertical="energy" />
      <EnergyLanding />
    </>
  );
}
