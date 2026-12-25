import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut Government | Bienestar Digital Gubernamental + Compliance',
  description:
    'Acceso anticipado — Propuesta de bienestar digital y compliance para el sector público. En evaluación regulatoria; no constituye compromiso contractual.',
  keywords: [
    'bienestar gubernamental',
    'compliance regulador',
    'transparencia pública',
    'bienestar digital gobierno',
    'seguridad nacional',
  ],
  openGraph: {
    title: 'ByeBut Government | Bienestar Digital Gubernamental',
    description:
      'Bienestar digital gubernamental con compliance integrado y transparencia pública.',
    url: 'https://byebut.com/government',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-government.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Government',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function GovernmentPage() {
  return <VerticalLandingBySegment landing="government" />;
}
