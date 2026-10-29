import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { casinoConfig } from '@/config/landings/casino-config';

export const metadata: Metadata = {
  title: 'ByeBut Casino | Eco-Dimming Inteligente + Ahorro Energético',
  description:
    'Gestión energética inteligente de displays 4K con ahorro sustancial. Reducción de huella de carbono sin comprometer la experiencia del cliente.',
  keywords: [
    'eco-dimming',
    'ahorro energético',
    'displays 4K',
    'casino',
    'sostenibilidad',
  ],
  openGraph: {
    title: 'ByeBut Casino | Eco-Dimming Inteligente',
    description:
      'Gestión energética inteligente de displays con eco-dimming adaptativo.',
    url: 'https://byebut.com/casino',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-casino.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Casino',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function CasinoPage() {
  return <VerticalLandingTemplate {...casinoConfig} />;
}
