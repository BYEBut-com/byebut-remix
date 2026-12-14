import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut Escuelas | Herramientas digitales para instituciones educativas',
  description:
    'Explorá las herramientas de ByeBut para instituciones educativas. La disponibilidad, las funciones y el tratamiento de datos dependen de cada módulo y configuración.',
  openGraph: {
    title: 'ByeBut Escuelas | Herramientas digitales para instituciones educativas',
    description:
      'Herramientas de ByeBut para instituciones educativas. El alcance se confirma por módulo y configuración.',
    url: 'https://byebut.com/schools',
    type: 'website',
  },
};

export const dynamic = 'force-dynamic';

export default function SchoolsPage() {
  return <VerticalLandingBySegment landing="school" />;
}
