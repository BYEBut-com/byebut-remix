import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Programa de partners | ByeBut',
    description:
      'Información sobre el programa de partners de ByeBut. La administración de claves y analíticas no está habilitada en esta vista.',
    path: '/partners',
  }),
  robots: { index: false, follow: false },
};

export default function PartnersLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
