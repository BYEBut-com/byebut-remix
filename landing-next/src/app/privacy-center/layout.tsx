import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Centro de transparencia y privacidad',
  description:
    'Consulta el mapa público de datos, modalidades de almacenamiento, controles y límites de seguridad de ByeBut.',
  path: '/privacy-center',
});

export default function PrivacyCenterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
