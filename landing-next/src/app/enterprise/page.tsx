import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'ByeBut para organizaciones',
  description:
    'Explorá las herramientas de ByeBut para organizaciones. La disponibilidad, las funciones y el tratamiento de datos dependen de cada módulo y configuración.',
  path: '/enterprise',
});

export const dynamic = 'force-dynamic';

export default function EnterprisePage() {
  return <VerticalLandingBySegment landing="enterprise" />;
}
