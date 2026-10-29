import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { officeConfig } from '@/config/landings/office-config';

export const metadata: Metadata = {
  title: 'ByeBut Office | Productividad Office + Work-Life Balance',
  description:
    'Prevención de burnout y productividad para equipos office. Detección de sobrecarga digital y recomendaciones de bienestar proactivas.',
  keywords: [
    'productividad office',
    'work-life balance',
    'prevención burnout',
    'meeting fatigue',
    'sobrecarga digital',
  ],
  openGraph: {
    title: 'ByeBut Office | Productividad Office',
    description:
      'Prevención de burnout y productividad para equipos office con bienestar digital.',
    url: 'https://byebut.com/office',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-office.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Office',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function OfficePage() {
  return <VerticalLandingTemplate {...officeConfig} />;
}
