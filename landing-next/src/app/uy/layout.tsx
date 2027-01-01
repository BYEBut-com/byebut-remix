import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'ByeBut en Uruguay: planes e indicadores',
  description:
    'Información de ByeBut para Uruguay, precios familiares publicados en UYU e indicadores económicos con actualización sujeta a la fuente.',
  path: '/uy',
});

export default function UruguayLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
