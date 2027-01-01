import type { Metadata } from 'next';
import DemoPageClient from './DemoPageClient';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Demos y herramientas de ByeBut',
  description:
    'Explorá las demos y herramientas de ByeBut. Cada ficha indica si requiere una cuenta; la disponibilidad de algunas funciones depende de servicios conectados.',
  path: '/demo',
});

export default function DemoPage() {
  return <DemoPageClient />;
}
