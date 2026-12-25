import type { Metadata } from 'next';
import EnergyLanding from './EnergyLanding';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';
import { serializeJsonLd } from '@/lib/structured-data';

export const metadata: Metadata = {
  title: 'ByeBut Energy — Eficiencia verificable por dispositivo | BEDS-2026',
  description:
    'Acceso anticipado — BEDS-2026 es un protocolo abierto de eficiencia energética a nivel dispositivo: identidad, telemetría con dedup, comandos y MRV con emission factors trazables. Ahorro potencial y evidencia exportable para pantallas, motores, electrodomésticos, GPUs, EVs y alumbrado; en evaluación regulatoria.',
  keywords: [
    'energy efficiency API',
    'device-level carbon accounting',
    'BEDS standard',
    'Scope 2 device reporting',
    'ESRS E1 devices',
    'smart TV energy management',
    'digital signage energy',
    'eco-mode verificado',
    'MRV energía dispositivos',
    'ahorro energético medible',
  ],
  openGraph: {
    title: 'ByeBut Energy — Eficiencia verificable para cada dispositivo',
    description:
      'El eco-mode te dice que ahorraste. BEDS-2026 te demuestra cuánto, con evidencia verificable, por cada dispositivo. Protocolo abierto multi-vendor.',
    url: 'https://byebut.com/energy',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/energy' },
};

export const dynamic = 'force-dynamic';

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: '¿Necesito hardware nuevo para usar BEDS?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No para pantallas: la PWA /tv corre en cualquier navegador de TV o signage. Para otros dispositivos se usa smart plug, gateway edge (Modbus/BACnet/OPC-UA) o la librería BEDS en firmware OEM.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Funciona con marcas que no son Samsung o LG?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Sí. BEDS-2026 es un protocolo abierto multi-vendor: cualquier dispositivo que implemente identidad, telemetría, comandos y MRV puede reportar.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Esto es un eco-mode más?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. Un eco-mode del fabricante no exporta telemetría ni evidencia. BEDS reporta cada sesión con dedup_key idempotente, emission_factor con fuente y metodología, y genera reportes MRV exportables (ESRS E1).',
      },
    },
    {
      '@type': 'Question',
      name: '¿Cómo se verifica el ahorro?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Cada evento de telemetría es deduplicado e idempotente y lleva su emission_factor con fuente y vigencia. Los agregados se pueden atestigar criptográficamente (self-attestation con anclaje blockchain). No es una certificación ISO 14064/14065.',
      },
    },
    {
      '@type': 'Question',
      name: '¿Qué pasa con mis datos?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'La telemetría es mínima por diseño: watts, duración y modo por dispositivo. Los reportes son agregados por flota u organización y exportables; no se venden datos crudos.',
      },
    },
  ],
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
