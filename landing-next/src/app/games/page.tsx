import type { Metadata } from 'next';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { GamesLandingClient } from '@/components/games/GamesLandingClient';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';

export const metadata: Metadata = {
  title: 'ByeBut Games | Juegos provably-fair para operadores B2B',
  description:
    'Vitrina de ByeBut Games: tragamonedas, ruleta y crash games con RNG comprometido (commit-reveal), skins por tema y exportación en paquete para plataformas licenciadas. Play-money / B2B.',
  keywords: [
    'byeBut games',
    'casino games B2B',
    'provably fair',
    'commit reveal RNG',
    'juegos white label',
    'slots ruleta crash games',
  ],
  openGraph: {
    title: 'ByeBut Games | Juegos provably-fair para operadores',
    description:
      'Slots, ruleta y crash con fairness verificable, skins por tema y export B2B. Play-money, para operadores licenciados.',
    url: 'https://byebut.com/games',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/games' },
};

export const dynamic = 'force-static';

/**
 * /games — landing PÚBLICA (sin auth) de ByeBut Games.
 * Vitrina B2B: datos estáticos de marketing + CTA a demo play-money
 * (/games/casino) o contacto comercial. No consume la API casino
 * (requiere x-sidecar-key, no llamable desde browser público).
 */
export default function GamesPage() {
  return (
    <main>
      <Header segment="casino" />
      <VerticalLegalNotice vertical="casino" />
      <GamesLandingClient />
      <FooterPremium segment="casino" />
    </main>
  );
}
