import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut Enterprise | Herramientas digitales para organizaciones',
  description:
    'Explorá las herramientas de ByeBut para organizaciones. La disponibilidad, las funciones y el tratamiento de datos dependen de cada módulo y configuración.',
  keywords: [
    'herramientas digitales para organizaciones',
    'software empresarial',
    'agente de dispositivo',
    'CLI',
  ],
  openGraph: {
    title: 'ByeBut Enterprise | Herramientas digitales para organizaciones',
    description:
      'Herramientas de ByeBut para organizaciones. La disponibilidad y las funciones dependen de cada módulo y configuración.',
    url: 'https://byebut.com/enterprise',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-enterprise.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Enterprise',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function EnterprisePage() {
  return <VerticalLandingBySegment landing="enterprise" />;
}
