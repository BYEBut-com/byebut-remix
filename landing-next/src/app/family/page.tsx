import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { familyConfig } from '@/config/landings/family-config';

export const metadata: Metadata = {
  title: 'ByeBut Family | Bienestar Digital Familiar + Límites Inteligentes',
  description:
    'Protege el bienestar digital de tu familia con límites inteligentes, monitoreo sin invasión y recompensas por tiempo offline. Solución familiar de bienestar digital.',
  keywords: [
    'bienestar familiar',
    'control parental',
    'límites de pantalla',
    'bienestar digital niños',
    'tiempo offline',
  ],
  openGraph: {
    title: 'ByeBut Family | Bienestar Digital Familiar',
    description:
      'Bienestar digital familiar con límites inteligentes y recompensas por tiempo offline.',
    url: 'https://byebut.com/family',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-family.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Family',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function FamilyPage() {
  return <VerticalLandingTemplate {...familyConfig} />;
}
