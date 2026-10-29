import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { governmentConfig } from '@/config/landings/government-config';

export const metadata: Metadata = {
  title: 'ByeBut Government | Bienestar Digital Gubernamental + Compliance',
  description:
    'Cumplimiento regulador, bienestar público y transparencia gubernamental con bienestar digital. Solución gubernamental de bienestar digital.',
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
  return <VerticalLandingTemplate {...governmentConfig} />;
}
