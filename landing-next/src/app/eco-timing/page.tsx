import type { Metadata } from 'next';
import VerticalLandingBySegment from '@/components/landings/VerticalLandingBySegment';

export const metadata: Metadata = {
  title: 'ByeBut Eco Timing | Eco-Dimming Inteligente + Ahorro Energético',
  description:
    'Acceso anticipado — Gestión energética inteligente de displays 4K en salas de entretenimiento. Ahorro potencial y reducción de huella de carbono sin comprometer la experiencia del cliente; en evaluación regulatoria.',
  keywords: ['eco-timing', 'eco-dimming', 'ahorro energético', 'displays 4K', 'sostenibilidad'],
  openGraph: {
    title: 'ByeBut Eco Timing | Eco-Dimming Inteligente',
    description: 'Gestión energética inteligente de displays con eco-dimming adaptativo.',
    url: 'https://byebut.com/eco-timing',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Eco Timing',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function EcoTimingPage() {
  return <VerticalLandingBySegment landing="eco-timing" />;
}
