import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut para startups | Herramientas digitales para equipos',
  description:
    'Explorá las herramientas de ByeBut para equipos tecnológicos. La disponibilidad, las funciones y el tratamiento de datos dependen de cada módulo y configuración.',
};

export const dynamic = 'force-dynamic';

export default function TechStartupsPage() {
  return <VerticalLandingBySegment landing="enterprise" />;
}
