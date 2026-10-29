import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { retailConfig } from '@/config/landings/retail-config';

export const metadata: Metadata = {
  title: 'ByeBut Retail | Bienestar Digital Retail + Productividad',
  description:
    'Eficiencia operativa y bienestar comercial para el retail moderno. Reducción de turnover y optimización de productividad con bienestar digital.',
  keywords: [
    'bienestar retail',
    'productividad retail',
    'reducción turnover',
    'retención talento',
    'equipo retail',
  ],
  openGraph: {
    title: 'ByeBut Retail | Bienestar Digital Retail',
    description:
      'Bienestar digital retail que reduce turnover y mejora productividad.',
    url: 'https://byebut.com/retail',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-retail.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Retail',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function RetailPage() {
  return <VerticalLandingTemplate {...retailConfig} />;
}
