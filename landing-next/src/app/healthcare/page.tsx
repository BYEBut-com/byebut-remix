import type { Metadata } from 'next';
import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { healthcareConfig } from '@/config/landings/healthcare-config';

export const metadata: Metadata = {
  title: 'ByeBut Healthcare | Bienestar Digital en Salud + Staff Burnout',
  description:
    'Mejora el bienestar de pacientes y reduce el burnout del staff con bienestar digital especializado. Solución de salud con monitoreo y analytics.',
  keywords: [
    'bienestar salud',
    'burnout staff',
    'satisfacción paciente',
    'bienestar digital hospital',
    'recuperación paciente',
  ],
  openGraph: {
    title: 'ByeBut Healthcare | Bienestar Digital en Salud',
    description:
      'Bienestar digital en salud que mejora satisfacción de pacientes y reduce burnout del staff.',
    url: 'https://byebut.com/healthcare',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-healthcare.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Healthcare',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function HealthcarePage() {
  return <VerticalLandingTemplate {...healthcareConfig} />;
}
