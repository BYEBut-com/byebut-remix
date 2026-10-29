import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { schoolConfig } from '@/config/landings/school-config';

export const metadata: Metadata = {
  title: 'ByeBut School | Bienestar Digital Escolar + Rendimiento Académico',
  description:
    'Mejora el rendimiento académico y el bienestar estudiantil con gestión de pantallas inteligente. Solución escolar de bienestar digital.',
  keywords: [
    'bienestar escolar',
    'rendimiento académico',
    'gestión de pantallas',
    'bienestar estudiantil',
    'ciberacoso',
  ],
  openGraph: {
    title: 'ByeBut School | Bienestar Digital Escolar',
    description:
      'Bienestar digital escolar que mejora rendimiento académico y previene ciberacoso.',
    url: 'https://byebut.com/school',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-school.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut School',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function SchoolPage() {
  return <VerticalLandingTemplate {...schoolConfig} />;
}
